import path from 'node:path'
import { config } from '../../config/index.js'
import { AppError } from '../../utils/app-error.js'
import { logger } from '../../utils/logger.js'
import type {
  DependencyEcosystem,
  DependencyLockfileType,
  DependencyScanRecord,
  DependencyTriggerType,
} from './dependencies.schemas.js'
import { assertProjectModifiable, getTargetById } from './dependency-targets.store.js'
import {
  completeScanFailure,
  completeScanSuccess,
  createRunningScan,
  failStaleRunningScans,
  STALE_SCAN_TIMEOUT_MS,
  type PackageInsertInput,
  type ScanSuccessCounts,
} from './dependency-scans.store.js'
import { mergeGoDependencies, parseGoMod, parseGoSum } from './go-manifest-parser.js'
import {
  mergePhpDependencies,
  parseComposerJson,
  parseComposerLock,
} from './php-manifest-parser.js'
import {
  cleanupStaleGitTempDirs,
  fetchGitSource,
  type GitSourceCredentials,
  type GitSourceFetcher,
} from './git-source-fetcher.js'
import { assertGitCredentialMatchesRepoUrl } from './git-origin.js'
import { getDecryptedGitCredentialToken } from './git-credentials.store.js'
import {
  isOutsideRoot,
  resolveAndValidateLocalPath,
  tryReadRegularFileWithinRoot,
} from './safe-file-read.js'
import {
  mergeNodeDependencies,
  parsePackageJson,
  parsePackageLockJson,
  parsePnpmLockYaml,
  parseYarnLock,
  type ParsedLockedPackage,
} from './node-manifest-parser.js'
import { ECOSYSTEM_DEFINITIONS, type OsvEcosystem } from './ecosystems.js'
import { queryOsvVulnerabilities } from './osv-client.js'
import { fetchLatestVersionsForPackages } from './registry-client.js'
import { classifyUpdate } from './semver.js'

export interface ScanOptions {
  allowedRoots?: string[]
  fetchImpl?: typeof fetch
  gitFetcher?: GitSourceFetcher
  ssrfEnabled?: boolean
  signal?: AbortSignal
}

export const MAX_CONCURRENT_SCANS = 2
const activeTargetScans = new Set<number>()
const activeScanControllers = new Map<number, AbortController>()

export interface ReconcileStaleScansOptions {
  nowMs?: number
  staleTimeoutMs?: number
  tempDir?: string
}

export interface ReconcileStaleScansResult {
  failedScans: number
  removedTempDirs: number
}

export function reconcileStaleDependencyScans(
  options: ReconcileStaleScansOptions = {},
): ReconcileStaleScansResult {
  const nowMs = options.nowMs ?? Date.now()
  const staleTimeoutMs = options.staleTimeoutMs ?? STALE_SCAN_TIMEOUT_MS
  const failedScans = failStaleRunningScans({ nowMs, staleTimeoutMs })
  const removedTempDirs = cleanupStaleGitTempDirs({
    nowMs,
    staleTimeoutMs,
    tempDir: options.tempDir,
  })
  return { failedScans, removedTempDirs }
}

export function abortActiveDependencyScans(): void {
  for (const controller of activeScanControllers.values()) {
    controller.abort()
  }
}

interface ScannedDirectoryResult {
  lockfileType: DependencyLockfileType | null
  packages: PackageInsertInput[]
  osvPackages: Array<{ name: string; version: string; ecosystem: OsvEcosystem }>
}

function readNodeLockfile(
  dirPath: string,
  boundaryRoot: string,
): {
  lockfileType: DependencyLockfileType | null
  packages: ParsedLockedPackage[] | null
} {
  const resolvedStart = path.resolve(dirPath)
  const resolvedBoundary = path.resolve(boundaryRoot)
  const effectiveBoundary = isOutsideRoot(resolvedBoundary, resolvedStart)
    ? resolvedStart
    : resolvedBoundary

  const nodeDef = ECOSYSTEM_DEFINITIONS.node
  let currentDir = resolvedStart
  while (true) {
    for (const lockfile of nodeDef.lockfiles) {
      const content = tryReadRegularFileWithinRoot(
        effectiveBoundary,
        path.join(currentDir, lockfile),
      )
      if (content === null) continue
      if (lockfile === 'pnpm-lock.yaml') {
        return { lockfileType: lockfile, packages: parsePnpmLockYaml(content) }
      }
      if (lockfile === 'package-lock.json') {
        return { lockfileType: lockfile, packages: parsePackageLockJson(content) }
      }
      if (lockfile === 'yarn.lock') {
        return { lockfileType: lockfile, packages: parseYarnLock(content) }
      }
    }

    if (!nodeDef.allowAncestorLockfile || currentDir === effectiveBoundary) {
      break
    }
    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir || isOutsideRoot(effectiveBoundary, parentDir)) {
      break
    }
    currentDir = parentDir
  }

  return { lockfileType: null, packages: null }
}

interface MergedEcosystemDep {
  name: string
  currentVersion: string
  isDirect: boolean
  isDev?: boolean
}

async function resolveEcosystemScan(
  ecosystem: DependencyEcosystem,
  lockfileType: DependencyLockfileType | null,
  mergedDeps: MergedEcosystemDep[],
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<ScannedDirectoryResult> {
  const { osvEcosystem } = ECOSYSTEM_DEFINITIONS[ecosystem]
  const directMerged = mergedDeps.filter((dep) => dep.isDirect)
  const latestVersions = await fetchLatestVersionsForPackages(
    directMerged,
    fetchImpl,
    ecosystem,
    signal,
  )

  const packages: PackageInsertInput[] = mergedDeps.map((dep) => {
    const latest = dep.isDirect
      ? (latestVersions.get(`${dep.name}@${dep.currentVersion}`) ?? null)
      : null
    return {
      name: dep.name,
      current_version: dep.currentVersion,
      latest_version: latest,
      update_type: dep.isDirect ? classifyUpdate(dep.currentVersion, latest) : 'none',
      is_direct: dep.isDirect,
      is_dev: dep.isDev ?? false,
      ecosystem,
    }
  })

  return {
    lockfileType,
    packages,
    osvPackages: mergedDeps.map((dep) => ({
      name: dep.name,
      version: dep.currentVersion,
      ecosystem: osvEcosystem,
    })),
  }
}

async function scanNodeDirectory(
  resolvedDir: string,
  fetchImpl: typeof fetch,
  boundaryRoot: string,
  signal?: AbortSignal,
): Promise<ScannedDirectoryResult> {
  const manifestFile = ECOSYSTEM_DEFINITIONS.node.manifestFile
  const packageJsonContent = tryReadRegularFileWithinRoot(
    resolvedDir,
    path.join(resolvedDir, manifestFile),
  )
  if (packageJsonContent === null) {
    throw new Error(`${manifestFile} not found in target directory`)
  }

  const directDeps = parsePackageJson(packageJsonContent)
  const { lockfileType, packages: lockedPackages } = readNodeLockfile(resolvedDir, boundaryRoot)
  const mergedDeps = mergeNodeDependencies(directDeps, lockedPackages)

  return resolveEcosystemScan('node', lockfileType, mergedDeps, fetchImpl, signal)
}

async function scanGoDirectory(
  resolvedDir: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<ScannedDirectoryResult> {
  const { manifestFile, lockfiles } = ECOSYSTEM_DEFINITIONS.go
  const lockfile = lockfiles[0]
  const goModContent = tryReadRegularFileWithinRoot(
    resolvedDir,
    path.join(resolvedDir, manifestFile),
  )
  if (goModContent === null) {
    throw new Error(`${manifestFile} not found in target directory`)
  }

  const modEntries = parseGoMod(goModContent)
  const goSumContent = tryReadRegularFileWithinRoot(resolvedDir, path.join(resolvedDir, lockfile))
  const hasGoSum = goSumContent !== null
  const sumEntries = hasGoSum ? parseGoSum(goSumContent) : null
  const mergedDeps = mergeGoDependencies(modEntries, sumEntries)

  return resolveEcosystemScan('go', hasGoSum ? lockfile : null, mergedDeps, fetchImpl, signal)
}

async function scanPhpDirectory(
  resolvedDir: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<ScannedDirectoryResult> {
  const { manifestFile, lockfiles } = ECOSYSTEM_DEFINITIONS.php
  const lockfile = lockfiles[0]
  const composerJsonContent = tryReadRegularFileWithinRoot(
    resolvedDir,
    path.join(resolvedDir, manifestFile),
  )
  if (composerJsonContent === null) {
    throw new Error(`${manifestFile} not found in target directory`)
  }

  const directDeps = parseComposerJson(composerJsonContent)
  const composerLockContent = tryReadRegularFileWithinRoot(
    resolvedDir,
    path.join(resolvedDir, lockfile),
  )
  const hasComposerLock = composerLockContent !== null
  const lockedPackages = hasComposerLock ? parseComposerLock(composerLockContent) : null
  const mergedDeps = mergePhpDependencies(directDeps, lockedPackages)

  return resolveEcosystemScan(
    'php',
    hasComposerLock ? lockfile : null,
    mergedDeps,
    fetchImpl,
    signal,
  )
}

export interface StartedDependencyScan {
  scan: DependencyScanRecord
  completion: Promise<DependencyScanRecord>
}

export function startDependencyScan(
  targetId: number,
  triggerType: DependencyTriggerType = 'manual',
  options: ScanOptions = {},
): StartedDependencyScan {
  const target = getTargetById(targetId)
  assertProjectModifiable(target.project_id)

  if (activeTargetScans.has(targetId)) {
    throw new AppError('A dependency scan is already running for this target', 409)
  }

  if (activeTargetScans.size >= MAX_CONCURRENT_SCANS) {
    throw new AppError(
      `Maximum concurrent dependency scans (${MAX_CONCURRENT_SCANS}) reached. Please try again shortly.`,
      429,
    )
  }

  const controller = new AbortController()
  const signal = options.signal
    ? AbortSignal.any([controller.signal, options.signal])
    : controller.signal

  activeTargetScans.add(targetId)
  activeScanControllers.set(targetId, controller)
  let scan: DependencyScanRecord
  try {
    scan = createRunningScan(targetId, triggerType)
  } catch (err) {
    activeScanControllers.delete(targetId)
    activeTargetScans.delete(targetId)
    throw err
  }

  const fetchImpl = options.fetchImpl ?? fetch
  const allowedRoots = options.allowedRoots ?? config.dependencyLocalRoots
  const gitFetcher = options.gitFetcher ?? fetchGitSource

  const completion = (async (): Promise<DependencyScanRecord> => {
    let cleanupSource: (() => void) | null = null

    try {
      if (signal.aborted) {
        throw new Error('Scan aborted due to shutdown')
      }

      let resolvedDir: string
      let boundaryRoot: string
      let commitSha: string | null = null

      if (target.source_type === 'git') {
        if (!target.repo_url) {
          throw new AppError('Repository URL is missing for git dependency target', 400)
        }
        let credentials: GitSourceCredentials | null = null
        if (target.git_credential_id !== null) {
          const decrypted = getDecryptedGitCredentialToken(target.git_credential_id)
          assertGitCredentialMatchesRepoUrl(target.repo_url, decrypted.allowed_origin)
          credentials = {
            username: decrypted.username,
            allowedOrigin: decrypted.allowed_origin,
            token: decrypted.token,
          }
        }
        const gitResult = await gitFetcher({
          repoUrl: target.repo_url,
          branch: target.branch,
          subpath: target.subpath,
          ecosystem: target.ecosystem,
          credentials,
          ssrfEnabled: options.ssrfEnabled ?? config.ssrfGuardEnabled,
          signal,
        })
        resolvedDir = gitResult.directory
        boundaryRoot = gitResult.rootDir ?? resolvedDir
        commitSha = gitResult.commitSha
        cleanupSource = gitResult.cleanup
      } else if (target.source_type === 'local' && target.local_path) {
        boundaryRoot = resolveAndValidateLocalPath(target.local_path, null, allowedRoots)
        resolvedDir = resolveAndValidateLocalPath(target.local_path, target.subpath, allowedRoots)
      } else {
        throw new AppError('Dependency target source configuration is invalid', 400)
      }

      if (signal.aborted) {
        throw new Error('Scan aborted due to shutdown')
      }

      let scanned: ScannedDirectoryResult
      if (target.ecosystem === 'go') {
        scanned = await scanGoDirectory(resolvedDir, fetchImpl, signal)
      } else if (target.ecosystem === 'php') {
        scanned = await scanPhpDirectory(resolvedDir, fetchImpl, signal)
      } else {
        scanned = await scanNodeDirectory(resolvedDir, fetchImpl, boundaryRoot, signal)
      }

      const { lockfileType, packages: packageRows, osvPackages } = scanned
      const vulnerabilities = await queryOsvVulnerabilities(osvPackages, fetchImpl, signal)

      if (signal.aborted) {
        throw new Error('Scan aborted due to shutdown')
      }

      const counts: ScanSuccessCounts = {
        lockfile_type: lockfileType,
        total_packages: packageRows.length,
        direct_packages: packageRows.filter((p) => p.is_direct).length,
        outdated_major: packageRows.filter((p) => p.update_type === 'major').length,
        outdated_minor: packageRows.filter((p) => p.update_type === 'minor').length,
        outdated_patch: packageRows.filter((p) => p.update_type === 'patch').length,
        vuln_critical: vulnerabilities.filter((v) => v.severity === 'critical').length,
        vuln_high: vulnerabilities.filter((v) => v.severity === 'high').length,
        vuln_medium: vulnerabilities.filter((v) => v.severity === 'medium').length,
        vuln_low: vulnerabilities.filter((v) => v.severity === 'low').length,
        vuln_unknown: vulnerabilities.filter((v) => v.severity === 'unknown').length,
      }

      const completed = completeScanSuccess(
        targetId,
        scan.id,
        counts,
        packageRows,
        vulnerabilities,
        commitSha,
      )
      return (
        completed ?? {
          ...scan,
          status: 'failed',
          error_message: 'Dependency target deleted before scan completed',
          finished_at: new Date().toISOString(),
        }
      )
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Dependency scan failed'
      logger.warn(`Dependency scan ${scan.id} failed for target ${targetId}: ${message}`)
      const failed = completeScanFailure(targetId, scan.id, message)
      return (
        failed ?? {
          ...scan,
          status: 'failed',
          error_message: message,
          finished_at: new Date().toISOString(),
        }
      )
    } finally {
      if (cleanupSource) {
        cleanupSource()
      }
      activeScanControllers.delete(targetId)
      activeTargetScans.delete(targetId)
    }
  })()

  return { scan, completion }
}

export async function runDependencyScan(
  targetId: number,
  triggerType: DependencyTriggerType = 'manual',
  options: ScanOptions = {},
): Promise<DependencyScanRecord> {
  const { completion } = startDependencyScan(targetId, triggerType, options)
  return completion
}
