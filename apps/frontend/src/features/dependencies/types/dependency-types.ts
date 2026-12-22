export type DependencySourceType = 'local' | 'git'
export type DependencyEcosystem = 'node' | 'go' | 'php'
export type DependencySchedule = 'manual' | 'daily' | 'weekly'
export type DependencyUpdateType = 'none' | 'patch' | 'minor' | 'major'
export type DependencySeverity = 'critical' | 'high' | 'medium' | 'low' | 'unknown'
export type DependencyScanStatus = 'running' | 'success' | 'failed'
export type DependencyTriggerType = 'manual' | 'scheduled'
export type DependencyLockfileType =
  'package-lock.json' | 'pnpm-lock.yaml' | 'yarn.lock' | 'go.sum' | 'composer.lock'

export const ECOSYSTEM_LABELS: Record<DependencyEcosystem, string> = {
  node: 'Node',
  go: 'Go',
  php: 'PHP',
}

export const ECOSYSTEM_OPTIONS: Array<{ value: DependencyEcosystem; label: string }> = [
  { value: 'node', label: 'Node' },
  { value: 'go', label: 'Go' },
  { value: 'php', label: 'PHP' },
]

export const SCHEDULE_LABELS: Record<DependencySchedule, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  manual: 'Manual',
}

export const SCHEDULE_OPTIONS: Array<{ value: DependencySchedule; label: string }> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'manual', label: 'Manual' },
]

export interface RawDependencyScanSummary {
  id: number
  status: DependencyScanStatus
  trigger_type: DependencyTriggerType
  commit_sha: string | null
  lockfile_type: DependencyLockfileType | null
  total_packages: number
  direct_packages: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
  error_message: string | null
  started_at: string
  finished_at: string | null
}

export interface RawDependencyTargetResponse {
  id: number
  project_id: number
  name: string
  source_type: DependencySourceType
  ecosystem: DependencyEcosystem
  repo_url: string | null
  branch: string | null
  git_credential_id: number | null
  local_path: string | null
  subpath: string | null
  schedule: DependencySchedule
  last_scan_at: string | null
  last_scan_status: DependencyScanStatus | null
  created_at: string
  updated_at: string
  latest_scan: RawDependencyScanSummary | null
  latest_success_scan?: RawDependencyScanSummary | null
}

export interface RawDependencyScanResponse extends RawDependencyScanSummary {
  target_id: number
  commit_sha: string | null
}

export interface RawDependencyPackageResponse {
  id: number
  target_id: number
  name: string
  current_version: string
  latest_version: string | null
  update_type: DependencyUpdateType
  is_direct: boolean
  is_dev: boolean
  ecosystem: DependencyEcosystem
}

export interface RawDependencyVulnerabilityResponse {
  id: number
  target_id: number
  package_name: string
  installed_version: string
  advisory_id: string
  aliases: string[]
  severity: DependencySeverity
  fixed_version: string | null
  summary: string | null
  reference_url: string | null
}

export interface RawDependencySnapshotResponse {
  target: RawDependencyTargetResponse
  latest_scan: RawDependencyScanResponse | null
  latest_success_scan?: RawDependencyScanResponse | null
  packages: RawDependencyPackageResponse[]
  vulnerabilities: RawDependencyVulnerabilityResponse[]
  scans: RawDependencyScanResponse[]
}

export interface DependencyScanSummary {
  id: number
  status: DependencyScanStatus
  triggerType: DependencyTriggerType
  commitSha: string | null
  lockfileType: DependencyLockfileType | null
  totalPackages: number
  directPackages: number
  outdatedMajor: number
  outdatedMinor: number
  outdatedPatch: number
  vulnCritical: number
  vulnHigh: number
  vulnMedium: number
  vulnLow: number
  vulnUnknown: number
  errorMessage: string | null
  startedAt: string
  finishedAt: string | null
}

export interface DependencyTarget {
  id: number
  projectId: number
  name: string
  sourceType: DependencySourceType
  ecosystem: DependencyEcosystem
  repoUrl: string | null
  branch: string | null
  gitCredentialId: number | null
  localPath: string | null
  subpath: string | null
  schedule: DependencySchedule
  lastScanAt: string | null
  lastScanStatus: DependencyScanStatus | null
  createdAt: string
  updatedAt: string
  latestScan: DependencyScanSummary | null
  latestSuccessScan: DependencyScanSummary | null
}

export interface DependencyScan extends DependencyScanSummary {
  targetId: number
  commitSha: string | null
}

export interface DependencyPackage {
  id: number
  targetId: number
  name: string
  currentVersion: string
  latestVersion: string | null
  updateType: DependencyUpdateType
  isDirect: boolean
  isDev: boolean
  ecosystem: DependencyEcosystem
}

export interface DependencyVulnerability {
  id: number
  targetId: number
  packageName: string
  installedVersion: string
  advisoryId: string
  aliases: string[]
  severity: DependencySeverity
  fixedVersion: string | null
  summary: string | null
  referenceUrl: string | null
}

export interface DependencySnapshot {
  target: DependencyTarget
  latestScan: DependencyScan | null
  latestSuccessScan: DependencyScan | null
  packages: DependencyPackage[]
  vulnerabilities: DependencyVulnerability[]
  scans: DependencyScan[]
}

export function mapScanSummary(raw: RawDependencyScanSummary): DependencyScanSummary {
  return {
    id: raw.id,
    status: raw.status,
    triggerType: raw.trigger_type,
    commitSha: raw.commit_sha ?? null,
    lockfileType: raw.lockfile_type,
    totalPackages: raw.total_packages,
    directPackages: raw.direct_packages,
    outdatedMajor: raw.outdated_major,
    outdatedMinor: raw.outdated_minor,
    outdatedPatch: raw.outdated_patch,
    vulnCritical: raw.vuln_critical,
    vulnHigh: raw.vuln_high,
    vulnMedium: raw.vuln_medium,
    vulnLow: raw.vuln_low,
    vulnUnknown: raw.vuln_unknown,
    errorMessage: raw.error_message,
    startedAt: raw.started_at,
    finishedAt: raw.finished_at,
  }
}

export function mapScanResponse(raw: RawDependencyScanResponse): DependencyScan {
  return {
    ...mapScanSummary(raw),
    targetId: raw.target_id,
    commitSha: raw.commit_sha,
  }
}

export function mapTargetResponse(raw: RawDependencyTargetResponse): DependencyTarget {
  return {
    id: raw.id,
    projectId: raw.project_id,
    name: raw.name,
    sourceType: raw.source_type,
    ecosystem: raw.ecosystem,
    repoUrl: raw.repo_url,
    branch: raw.branch,
    gitCredentialId: raw.git_credential_id,
    localPath: raw.local_path,
    subpath: raw.subpath,
    schedule: raw.schedule,
    lastScanAt: raw.last_scan_at,
    lastScanStatus: raw.last_scan_status,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    latestScan: raw.latest_scan ? mapScanSummary(raw.latest_scan) : null,
    latestSuccessScan: raw.latest_success_scan ? mapScanSummary(raw.latest_success_scan) : null,
  }
}

export function mapPackageResponse(raw: RawDependencyPackageResponse): DependencyPackage {
  return {
    id: raw.id,
    targetId: raw.target_id,
    name: raw.name,
    currentVersion: raw.current_version,
    latestVersion: raw.latest_version,
    updateType: raw.update_type,
    isDirect: raw.is_direct,
    isDev: raw.is_dev,
    ecosystem: raw.ecosystem,
  }
}

export function mapVulnerabilityResponse(
  raw: RawDependencyVulnerabilityResponse,
): DependencyVulnerability {
  return {
    id: raw.id,
    targetId: raw.target_id,
    packageName: raw.package_name,
    installedVersion: raw.installed_version,
    advisoryId: raw.advisory_id,
    aliases: raw.aliases,
    severity: raw.severity,
    fixedVersion: raw.fixed_version,
    summary: raw.summary,
    referenceUrl: raw.reference_url,
  }
}

export function mapSnapshotResponse(raw: RawDependencySnapshotResponse): DependencySnapshot {
  return {
    target: mapTargetResponse(raw.target),
    latestScan: raw.latest_scan ? mapScanResponse(raw.latest_scan) : null,
    latestSuccessScan: raw.latest_success_scan ? mapScanResponse(raw.latest_success_scan) : null,
    packages: raw.packages.map(mapPackageResponse),
    vulnerabilities: raw.vulnerabilities.map(mapVulnerabilityResponse),
    scans: raw.scans.map(mapScanResponse),
  }
}

export type GlobalDependencySeverityFilter =
  'any' | 'none' | 'critical' | 'high' | 'medium' | 'low' | 'unknown'

export interface GlobalDependenciesFilter {
  ecosystem?: DependencyEcosystem
  projectId?: number
  severity?: GlobalDependencySeverityFilter
  search?: string
}

export interface RawGlobalDependencyTargetResponse extends RawDependencyTargetResponse {
  project_name: string
  project_key: string
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
}

export interface RawGlobalDependenciesTotals {
  target_count: number
  project_count: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  vuln_unknown: number
}

export interface RawGlobalDependenciesOverviewResponse {
  targets: RawGlobalDependencyTargetResponse[]
  totals: RawGlobalDependenciesTotals
  projects: Array<{ id: number; name: string; key: string }>
}

export interface GlobalDependencyTarget extends DependencyTarget {
  projectName: string
  projectKey: string
  outdatedMajor: number
  outdatedMinor: number
  outdatedPatch: number
  vulnCritical: number
  vulnHigh: number
  vulnMedium: number
  vulnLow: number
  vulnUnknown: number
}

export interface GlobalDependenciesTotals {
  targetCount: number
  projectCount: number
  outdatedMajor: number
  outdatedMinor: number
  outdatedPatch: number
  vulnCritical: number
  vulnHigh: number
  vulnMedium: number
  vulnLow: number
  vulnUnknown: number
}

export interface GlobalDependenciesOverview {
  targets: GlobalDependencyTarget[]
  totals: GlobalDependenciesTotals
  projects: Array<{ id: number; name: string; key: string }>
}

export function mapGlobalDependenciesOverviewResponse(
  raw: RawGlobalDependenciesOverviewResponse,
): GlobalDependenciesOverview {
  return {
    targets: raw.targets.map((t) => ({
      ...mapTargetResponse(t),
      projectName: t.project_name,
      projectKey: t.project_key,
      outdatedMajor: t.outdated_major,
      outdatedMinor: t.outdated_minor,
      outdatedPatch: t.outdated_patch,
      vulnCritical: t.vuln_critical,
      vulnHigh: t.vuln_high,
      vulnMedium: t.vuln_medium,
      vulnLow: t.vuln_low,
      vulnUnknown: t.vuln_unknown,
    })),
    totals: {
      targetCount: raw.totals.target_count,
      projectCount: raw.totals.project_count,
      outdatedMajor: raw.totals.outdated_major,
      outdatedMinor: raw.totals.outdated_minor,
      outdatedPatch: raw.totals.outdated_patch,
      vulnCritical: raw.totals.vuln_critical,
      vulnHigh: raw.totals.vuln_high,
      vulnMedium: raw.totals.vuln_medium,
      vulnLow: raw.totals.vuln_low,
      vulnUnknown: raw.totals.vuln_unknown,
    },
    projects: raw.projects,
  }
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
