import fs from 'node:fs'
import path from 'node:path'
import { config } from '../../config/index.js'
import { AppError } from '../../utils/app-error.js'
import { logger } from '../../utils/logger.js'
import type {
  DependencyLockfileType,
  DependencyScanRecord,
  DependencyTriggerType,
} from './dependencies.schemas.js'
import { assertProjectModifiable, getTargetById } from './dependency-targets.store.js'
import {
  completeScanFailure,
  completeScanSuccess,
  createRunningScan,
  type PackageInsertInput,
  type ScanSuccessCounts,
} from './dependency-scans.store.js'
import { mergeGoDependencies, parseGoMod, parseGoSum } from './go-manifest-parser.js'
import {
  mergePhpDependencies,
  parseComposerJson,
  parseComposerLock,
} from './php-manifest-parser.js'
import { resolveAndValidateLocalPath } from './local-path.js'
import {
  mergeNodeDependencies,
  parsePackageJson,
  parsePackageLockJson,
  parsePnpmLockYaml,
  parseYarnLock,
  type ParsedLockedPackage,
} from './node-manifest-parser.js'
import { queryOsvVulnerabilities, type OsvEcosystem } from './osv-client.js'
import { fetchLatestVersionsForPackages } from './registry-client.js'
import { classifyUpdate } from './semver.js'

export interface ScanOptions {
  allowedRoots?: string[]
  fetchImpl?: typeof fetch
}

const activeTargetScans = new Set<number>()

interface ScannedDirectoryResult {
  lockfileType: DependencyLockfileType | null
  packages: PackageInsertInput[]
  osvPackages: Array<{ name: string; version: string; ecosystem: OsvEcosystem }>
}

function readNodeLockfile(dirPath: string): {
  lockfileType: DependencyLockfileType | null
  packages: ParsedLockedPackage[] | null
} {
  const pnpmPath = path.join(dirPath, 'pnpm-lock.yaml')
  if (fs.existsSync(pnpmPath)) {
    return {
      lockfileType: 'pnpm-lock.yaml',
      packages: parsePnpmLockYaml(fs.readFileSync(pnpmPath, 'utf8')),
    }
  }

  const npmPath = path.join(dirPath, 'package-lock.json')
  if (fs.existsSync(npmPath)) {
    return {
      lockfileType: 'package-lock.json',
      packages: parsePackageLockJson(fs.readFileSync(npmPath, 'utf8')),
    }
  }

  const yarnPath = path.join(dirPath, 'yarn.lock')
  if (fs.existsSync(yarnPath)) {
    return {
      lockfileType: 'yarn.lock',
      packages: parseYarnLock(fs.readFileSync(yarnPath, 'utf8')),
    }
  }

  return { lockfileType: null, packages: null }
}

async function scanNodeDirectory(
  resolvedDir: string,
  fetchImpl: typeof fetch,
): Promise<ScannedDirectoryResult> {
  const packageJsonPath = path.join(resolvedDir, 'package.json')
  if (!fs.existsSync(packageJsonPath)) {
    throw new Error(`package.json not found in ${resolvedDir}`)
  }

  const directDeps = parsePackageJson(fs.readFileSync(packageJsonPath, 'utf8'))
  const { lockfileType, packages: lockedPackages } = readNodeLockfile(resolvedDir)
  const mergedDeps = mergeNodeDependencies(directDeps, lockedPackages)

  const directMerged = mergedDeps.filter((dep) => dep.isDirect)
  const latestVersions = await fetchLatestVersionsForPackages(directMerged, fetchImpl, 'node')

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
      is_dev: dep.isDev,
      ecosystem: 'node',
    }
  })

  return {
    lockfileType,
    packages,
    osvPackages: mergedDeps.map((dep) => ({
      name: dep.name,
      version: dep.currentVersion,
      ecosystem: 'npm' as const,
    })),
  }
}

async function scanGoDirectory(
  resolvedDir: string,
  fetchImpl: typeof fetch,
): Promise<ScannedDirectoryResult> {
  const goModPath = path.join(resolvedDir, 'go.mod')
  if (!fs.existsSync(goModPath)) {
    throw new Error(`go.mod not found in ${resolvedDir}`)
  }

  const modEntries = parseGoMod(fs.readFileSync(goModPath, 'utf8'))
  const goSumPath = path.join(resolvedDir, 'go.sum')
  const hasGoSum = fs.existsSync(goSumPath)
  const sumEntries = hasGoSum ? parseGoSum(fs.readFileSync(goSumPath, 'utf8')) : null
  const mergedDeps = mergeGoDependencies(modEntries, sumEntries)

  const directMerged = mergedDeps.filter((dep) => dep.isDirect)
  const latestVersions = await fetchLatestVersionsForPackages(directMerged, fetchImpl, 'go')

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
      is_dev: false,
      ecosystem: 'go',
    }
  })

  return {
    lockfileType: hasGoSum ? 'go.sum' : null,
    packages,
    osvPackages: mergedDeps.map((dep) => ({
      name: dep.name,
      version: dep.currentVersion,
      ecosystem: 'Go' as const,
    })),
  }
}

async function scanPhpDirectory(
  resolvedDir: string,
  fetchImpl: typeof fetch,
): Promise<ScannedDirectoryResult> {
  const composerJsonPath = path.join(resolvedDir, 'composer.json')
  if (!fs.existsSync(composerJsonPath)) {
    throw new Error(`composer.json not found in ${resolvedDir}`)
  }

  const directDeps = parseComposerJson(fs.readFileSync(composerJsonPath, 'utf8'))
  const composerLockPath = path.join(resolvedDir, 'composer.lock')
  const hasComposerLock = fs.existsSync(composerLockPath)
  const lockedPackages = hasComposerLock
    ? parseComposerLock(fs.readFileSync(composerLockPath, 'utf8'))
    : null
  const mergedDeps = mergePhpDependencies(directDeps, lockedPackages)

  const directMerged = mergedDeps.filter((dep) => dep.isDirect)
  const latestVersions = await fetchLatestVersionsForPackages(directMerged, fetchImpl, 'php')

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
      is_dev: dep.isDev,
      ecosystem: 'php',
    }
  })

  return {
    lockfileType: hasComposerLock ? 'composer.lock' : null,
    packages,
    osvPackages: mergedDeps.map((dep) => ({
      name: dep.name,
      version: dep.currentVersion,
      ecosystem: 'Packagist' as const,
    })),
  }
}

export async function runDependencyScan(
  targetId: number,
  triggerType: DependencyTriggerType = 'manual',
  options: ScanOptions = {},
): Promise<DependencyScanRecord> {
  const target = getTargetById(targetId)
  if (triggerType === 'manual') {
    assertProjectModifiable(target.project_id)
  }

  if (activeTargetScans.has(targetId)) {
    throw new AppError('A dependency scan is already running for this target', 409)
  }

  activeTargetScans.add(targetId)
  const scan = createRunningScan(targetId, triggerType)
  const fetchImpl = options.fetchImpl ?? fetch
  const allowedRoots = options.allowedRoots ?? config.dependencyLocalRoots

  try {
    if (target.source_type !== 'local' || !target.local_path) {
      throw new AppError('Only local-path dependency targets are supported', 400)
    }

    const resolvedDir = resolveAndValidateLocalPath(target.local_path, target.subpath, allowedRoots)
    let scanned: ScannedDirectoryResult
    if (target.ecosystem === 'go') {
      scanned = await scanGoDirectory(resolvedDir, fetchImpl)
    } else if (target.ecosystem === 'php') {
      scanned = await scanPhpDirectory(resolvedDir, fetchImpl)
    } else {
      scanned = await scanNodeDirectory(resolvedDir, fetchImpl)
    }

    const { lockfileType, packages: packageRows, osvPackages } = scanned
    const vulnerabilities = await queryOsvVulnerabilities(osvPackages, fetchImpl)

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
    }

    return completeScanSuccess(targetId, scan.id, counts, packageRows, vulnerabilities)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Dependency scan failed'
    logger.warn(`Dependency scan ${scan.id} failed for target ${targetId}: ${message}`)
    return completeScanFailure(targetId, scan.id, message)
  } finally {
    activeTargetScans.delete(targetId)
  }
}
