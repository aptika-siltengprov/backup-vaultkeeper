import type {
  DependencyPackage,
  DependencySeverity,
  DependencyVulnerability,
} from '../types/dependency-types'

export interface VulnerabilityCounts {
  vulnCritical: number
  vulnHigh: number
  vulnMedium: number
  vulnLow: number
  vulnUnknown: number
}

export interface OutdatedCounts {
  outdatedMajor: number
  outdatedMinor: number
  outdatedPatch: number
}

export interface DependencySnapshotFilters {
  search: string
  update: string
  scope: string
  severity: string[]
}

export const DEFAULT_SNAPSHOT_FILTERS: DependencySnapshotFilters = {
  search: '',
  update: '',
  scope: '',
  severity: [],
}

export function getVulnerabilityTotal(counts: VulnerabilityCounts): number {
  return (
    counts.vulnCritical + counts.vulnHigh + counts.vulnMedium + counts.vulnLow + counts.vulnUnknown
  )
}

export function getOutdatedTotal(counts: OutdatedCounts): number {
  return counts.outdatedMajor + counts.outdatedMinor + counts.outdatedPatch
}

export function getSeverityBadgeVariant(
  severity: DependencySeverity,
): 'destructive' | 'secondary' | 'outline' {
  if (severity === 'critical' || severity === 'high') return 'destructive'
  if (severity === 'medium') return 'secondary'
  return 'outline'
}

export function packageVersionKey(packageName: string, version: string): string {
  return `${packageName}@${version}`
}

export function buildPackageScopeMap(packages: DependencyPackage[]): Map<string, boolean> {
  const map = new Map<string, boolean>()
  for (const pkg of packages) {
    const key = packageVersionKey(pkg.name, pkg.currentVersion)
    const existing = map.get(key)
    map.set(key, existing === false ? false : pkg.isDev)
  }
  return map
}

export function filterPackages(
  packages: DependencyPackage[],
  filters: DependencySnapshotFilters,
): DependencyPackage[] {
  const query = filters.search.trim().toLowerCase()
  return packages.filter((pkg) => {
    if (query && !pkg.name.toLowerCase().includes(query)) return false
    if (filters.update === 'outdated' && pkg.updateType === 'none') return false
    if (filters.update && filters.update !== 'outdated' && pkg.updateType !== filters.update) {
      return false
    }
    if (filters.scope === 'dev' && !pkg.isDev) return false
    if (filters.scope === 'runtime' && pkg.isDev) return false
    return true
  })
}

export function filterVulnerabilities(
  vulnerabilities: DependencyVulnerability[],
  filters: DependencySnapshotFilters,
  packageScopeMap: Map<string, boolean>,
): DependencyVulnerability[] {
  const query = filters.search.trim().toLowerCase()
  return vulnerabilities.filter((vuln) => {
    if (filters.severity.length > 0 && !filters.severity.includes(vuln.severity)) return false
    if (filters.scope === 'dev' || filters.scope === 'runtime') {
      const isDev = packageScopeMap.get(packageVersionKey(vuln.packageName, vuln.installedVersion))
      if (isDev !== undefined) {
        if (filters.scope === 'dev' && !isDev) return false
        if (filters.scope === 'runtime' && isDev) return false
      }
    }
    if (
      query &&
      !vuln.packageName.toLowerCase().includes(query) &&
      !vuln.advisoryId.toLowerCase().includes(query) &&
      !(vuln.summary ?? '').toLowerCase().includes(query)
    ) {
      return false
    }
    return true
  })
}
