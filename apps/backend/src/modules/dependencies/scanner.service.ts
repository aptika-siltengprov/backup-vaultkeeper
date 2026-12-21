import fs from 'node:fs'
import path from 'node:path'
import { config } from '../../config/index.js'
import { AppError } from '../../utils/app-error.js'
import { logger } from '../../utils/logger.js'
import type {
  DependencyScanRecord,
  DependencyTriggerType,
  NodeLockfileType,
} from './dependencies.schemas.js'
import { assertProjectModifiable, getTargetById } from './dependency-targets.store.js'
import {
  completeScanFailure,
  completeScanSuccess,
  createRunningScan,
  type PackageInsertInput,
  type ScanSuccessCounts,
} from './dependency-scans.store.js'
import { resolveAndValidateLocalPath } from './local-path.js'
import {
  mergeNodeDependencies,
  parsePackageJson,
  parsePackageLockJson,
  parsePnpmLockYaml,
  parseYarnLock,
  type ParsedLockedPackage,
} from './node-manifest-parser.js'
import { queryOsvVulnerabilities } from './osv-client.js'
import { fetchLatestVersionsForPackages } from './registry-client.js'
import { classifyUpdate } from './semver.js'

export interface ScanOptions {
  allowedRoots?: string[]
  fetchImpl?: typeof fetch
}

const activeTargetScans = new Set<number>()

function readLockfile(dirPath: string): {
  lockfileType: NodeLockfileType | null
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
    const packageJsonPath = path.join(resolvedDir, 'package.json')
    if (!fs.existsSync(packageJsonPath)) {
      throw new Error(`package.json not found in ${resolvedDir}`)
    }

    const directDeps = parsePackageJson(fs.readFileSync(packageJsonPath, 'utf8'))
    const { lockfileType, packages: lockedPackages } = readLockfile(resolvedDir)
    const mergedDeps = mergeNodeDependencies(directDeps, lockedPackages)

    const directMerged = mergedDeps.filter((dep) => dep.isDirect)
    const latestVersions = await fetchLatestVersionsForPackages(directMerged, fetchImpl)

    const packageRows: PackageInsertInput[] = mergedDeps.map((dep) => {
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

    const vulnerabilities = await queryOsvVulnerabilities(
      mergedDeps.map((dep) => ({
        name: dep.name,
        version: dep.currentVersion,
        ecosystem: 'npm' as const,
      })),
      fetchImpl,
    )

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
