import { db } from '../../db.js'
import { listProjects } from '../projects/index.js'
import type {
  DependenciesProjectSummary,
  DependencyEcosystem,
  DependencyLockfileType,
  DependencyScanStatus,
  DependencyScanSummary,
  DependencySourceType,
  DependencyTriggerType,
  GlobalDependenciesOverviewResponse,
  GlobalDependenciesQuery,
  GlobalDependenciesTotals,
  GlobalDependencyTargetRecord,
} from './dependencies.schemas.js'

interface TargetRow {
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
  schedule: 'manual' | 'daily' | 'weekly'
  last_scan_at: string | null
  last_scan_status: DependencyScanStatus | null
  created_at: string
  updated_at: string
}

interface ScanCountRow {
  id: number
  target_id: number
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
  error_message: string | null
  started_at: string
  finished_at: string | null
}

function createEmptyProjectSummary(): DependenciesProjectSummary {
  return {
    configured: false,
    target_count: 0,
    outdated_major: 0,
    outdated_minor: 0,
    outdated_patch: 0,
    vuln_critical: 0,
    vuln_high: 0,
    vuln_medium: 0,
    vuln_low: 0,
    last_scan_status: null,
    last_scan_at: null,
  }
}

function createEmptyTotals(): GlobalDependenciesTotals {
  return {
    target_count: 0,
    project_count: 0,
    outdated_major: 0,
    outdated_minor: 0,
    outdated_patch: 0,
    vuln_critical: 0,
    vuln_high: 0,
    vuln_medium: 0,
    vuln_low: 0,
  }
}

function getLatestScansByTargetIds(
  targetIds: number[],
  onlySuccess: boolean,
): Map<number, ScanCountRow> {
  const result = new Map<number, ScanCountRow>()
  if (targetIds.length === 0) return result

  const placeholders = targetIds.map(() => '?').join(', ')
  const statusClause = onlySuccess ? "AND status = 'success'" : ''
  const rows = db
    .prepare(
      `SELECT id, target_id, status, trigger_type, commit_sha, lockfile_type,
              total_packages, direct_packages,
              outdated_major, outdated_minor, outdated_patch,
              vuln_critical, vuln_high, vuln_medium, vuln_low,
              error_message, started_at, finished_at
       FROM dependency_scans
       WHERE target_id IN (${placeholders}) ${statusClause}
       ORDER BY id DESC`,
    )
    .all(...targetIds) as ScanCountRow[]

  for (const row of rows) {
    if (!result.has(row.target_id)) {
      result.set(row.target_id, row)
    }
  }
  return result
}

function toScanSummary(row: ScanCountRow): DependencyScanSummary {
  return {
    id: row.id,
    status: row.status,
    trigger_type: row.trigger_type,
    commit_sha: row.commit_sha,
    lockfile_type: row.lockfile_type,
    total_packages: row.total_packages,
    direct_packages: row.direct_packages,
    outdated_major: row.outdated_major,
    outdated_minor: row.outdated_minor,
    outdated_patch: row.outdated_patch,
    vuln_critical: row.vuln_critical,
    vuln_high: row.vuln_high,
    vuln_medium: row.vuln_medium,
    vuln_low: row.vuln_low,
    error_message: row.error_message,
    started_at: row.started_at,
    finished_at: row.finished_at,
  }
}

export function getDependenciesSummariesByProjectIds(
  projectIds: number[],
): Map<number, DependenciesProjectSummary> {
  const result = new Map<number, DependenciesProjectSummary>()
  if (projectIds.length === 0) return result

  for (const id of projectIds) {
    result.set(id, createEmptyProjectSummary())
  }

  const placeholders = projectIds.map(() => '?').join(', ')
  const targets = db
    .prepare(
      `SELECT id, project_id, last_scan_at, last_scan_status
       FROM dependency_targets
       WHERE project_id IN (${placeholders})`,
    )
    .all(...projectIds) as Array<{
    id: number
    project_id: number
    last_scan_at: string | null
    last_scan_status: DependencyScanStatus | null
  }>

  if (targets.length === 0) return result

  const latestSuccessMap = getLatestScansByTargetIds(
    targets.map((t) => t.id),
    true,
  )

  for (const target of targets) {
    const entry = result.get(target.project_id)
    if (!entry) continue

    entry.configured = true
    entry.target_count += 1

    const goodScan = latestSuccessMap.get(target.id)
    if (goodScan) {
      entry.outdated_major += goodScan.outdated_major
      entry.outdated_minor += goodScan.outdated_minor
      entry.outdated_patch += goodScan.outdated_patch
      entry.vuln_critical += goodScan.vuln_critical
      entry.vuln_high += goodScan.vuln_high
      entry.vuln_medium += goodScan.vuln_medium
      entry.vuln_low += goodScan.vuln_low
    }

    if (target.last_scan_at && (!entry.last_scan_at || target.last_scan_at > entry.last_scan_at)) {
      entry.last_scan_at = target.last_scan_at
      entry.last_scan_status = target.last_scan_status
    }
  }

  return result
}

function matchesSeverityFilter(
  scan: ScanCountRow | undefined,
  severity: GlobalDependenciesQuery['severity'],
): boolean {
  if (!severity) return true
  const c = scan?.vuln_critical ?? 0
  const h = scan?.vuln_high ?? 0
  const m = scan?.vuln_medium ?? 0
  const l = scan?.vuln_low ?? 0
  const total = c + h + m + l

  switch (severity) {
    case 'any':
      return total > 0
    case 'none':
      return total === 0
    case 'critical':
      return c > 0
    case 'high':
      return h > 0
    case 'medium':
      return m > 0
    case 'low':
      return l > 0
  }
}

export function listGlobalDependencyTargets(
  query: GlobalDependenciesQuery = {},
): GlobalDependenciesOverviewResponse {
  const activeProjects = listProjects(false).map((p) => ({
    id: p.id,
    name: p.name,
    key: p.key,
  }))
  const projectMap = new Map(activeProjects.map((p) => [p.id, p]))

  if (activeProjects.length === 0) {
    return { targets: [], totals: createEmptyTotals(), projects: [] }
  }

  const candidateProjectIds = query.projectId
    ? projectMap.has(query.projectId)
      ? [query.projectId]
      : []
    : activeProjects.map((p) => p.id)

  if (candidateProjectIds.length === 0) {
    return { targets: [], totals: createEmptyTotals(), projects: activeProjects }
  }

  const placeholders = candidateProjectIds.map(() => '?').join(', ')
  const rows = db
    .prepare(
      `SELECT * FROM dependency_targets
       WHERE project_id IN (${placeholders})
       ORDER BY name ASC, id ASC`,
    )
    .all(...candidateProjectIds) as TargetRow[]

  const targetIds = rows.map((r) => r.id)
  const latestScanMap = getLatestScansByTargetIds(targetIds, false)
  const latestSuccessMap = getLatestScansByTargetIds(targetIds, true)
  const searchLower = query.search?.trim().toLowerCase() ?? ''

  const targets: GlobalDependencyTargetRecord[] = []
  const totals = createEmptyTotals()
  const matchedProjectIds = new Set<number>()

  for (const row of rows) {
    if (query.ecosystem && row.ecosystem !== query.ecosystem) continue
    const project = projectMap.get(row.project_id)
    if (!project) continue

    const goodScan = latestSuccessMap.get(row.id)
    if (!matchesSeverityFilter(goodScan, query.severity)) continue

    if (searchLower) {
      const haystack = [
        row.name,
        project.name,
        project.key,
        row.repo_url ?? '',
        row.local_path ?? '',
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(searchLower)) continue
    }

    const latestScan = latestScanMap.get(row.id)
    targets.push({
      ...row,
      project_name: project.name,
      project_key: project.key,
      latest_scan: latestScan ? toScanSummary(latestScan) : null,
      outdated_major: goodScan?.outdated_major ?? 0,
      outdated_minor: goodScan?.outdated_minor ?? 0,
      outdated_patch: goodScan?.outdated_patch ?? 0,
      vuln_critical: goodScan?.vuln_critical ?? 0,
      vuln_high: goodScan?.vuln_high ?? 0,
      vuln_medium: goodScan?.vuln_medium ?? 0,
      vuln_low: goodScan?.vuln_low ?? 0,
    })

    matchedProjectIds.add(project.id)
    totals.target_count += 1
    if (goodScan) {
      totals.outdated_major += goodScan.outdated_major
      totals.outdated_minor += goodScan.outdated_minor
      totals.outdated_patch += goodScan.outdated_patch
      totals.vuln_critical += goodScan.vuln_critical
      totals.vuln_high += goodScan.vuln_high
      totals.vuln_medium += goodScan.vuln_medium
      totals.vuln_low += goodScan.vuln_low
    }
  }

  totals.project_count = matchedProjectIds.size

  return {
    targets,
    totals,
    projects: activeProjects,
  }
}
