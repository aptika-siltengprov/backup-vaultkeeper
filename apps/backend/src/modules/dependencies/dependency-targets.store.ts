import { db } from '../../db.js'
import { AppError } from '../../utils/app-error.js'
import { getProjectById } from '../projects/index.js'
import type {
  DependencyEcosystem,
  DependencyLockfileType,
  DependencyPackageRecord,
  DependencyScanRecord,
  DependencyScanStatus,
  DependencyScanSummary,
  DependencySchedule,
  DependencySeverity,
  DependencySnapshotResponse,
  DependencySourceType,
  DependencyTargetRecord,
  DependencyTriggerType,
  DependencyUpdateType,
  DependencyVulnerabilityRecord,
} from './dependencies.schemas.js'
import { MAX_SCAN_HISTORY_PER_TARGET } from './dependency-scans.store.js'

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
  schedule: DependencySchedule
  last_scan_at: string | null
  last_scan_status: DependencyScanStatus | null
  created_at: string
  updated_at: string
}

interface ScanSummaryRow {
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

interface ScanCountRow extends ScanSummaryRow {
  target_id: number
}

interface PackageRow {
  id: number
  target_id: number
  name: string
  current_version: string
  latest_version: string | null
  update_type: DependencyUpdateType
  is_direct: number
  is_dev: number
  ecosystem: DependencyEcosystem
}

interface VulnerabilityRow {
  id: number
  target_id: number
  package_name: string
  installed_version: string
  advisory_id: string
  aliases_json: string
  severity: DependencySeverity
  fixed_version: string | null
  summary: string | null
  reference_url: string | null
}

export interface ScheduledDependencyTarget {
  id: number
  project_id: number
  schedule: Exclude<DependencySchedule, 'manual'>
  last_scan_at: string | null
  last_scan_status: DependencyScanStatus | null
}

function getLatestScanRowsByTargetIds(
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
              vuln_critical, vuln_high, vuln_medium, vuln_low, vuln_unknown,
              error_message, started_at, finished_at
       FROM (
         SELECT id, target_id, status, trigger_type, commit_sha, lockfile_type,
                total_packages, direct_packages,
                outdated_major, outdated_minor, outdated_patch,
                vuln_critical, vuln_high, vuln_medium, vuln_low, vuln_unknown,
                error_message, started_at, finished_at,
                ROW_NUMBER() OVER (PARTITION BY target_id ORDER BY id DESC) AS rn
         FROM dependency_scans
         WHERE target_id IN (${placeholders}) ${statusClause}
       )
       WHERE rn = 1`,
    )
    .all(...targetIds) as ScanCountRow[]

  for (const row of rows) {
    result.set(row.target_id, row)
  }
  return result
}

function toScanSummary(row: ScanSummaryRow): DependencyScanSummary {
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
    vuln_unknown: row.vuln_unknown,
    error_message: row.error_message,
    started_at: row.started_at,
    finished_at: row.finished_at,
  }
}

function mapPackageRow(row: PackageRow): DependencyPackageRecord {
  return {
    id: row.id,
    target_id: row.target_id,
    name: row.name,
    current_version: row.current_version,
    latest_version: row.latest_version,
    update_type: row.update_type,
    is_direct: row.is_direct === 1,
    is_dev: row.is_dev === 1,
    ecosystem: row.ecosystem,
  }
}

function mapVulnerabilityRow(row: VulnerabilityRow): DependencyVulnerabilityRecord {
  let aliases: string[] = []
  try {
    const parsed = JSON.parse(row.aliases_json) as unknown
    if (Array.isArray(parsed)) {
      aliases = parsed.filter((item): item is string => typeof item === 'string')
    }
  } catch {
    aliases = []
  }

  return {
    id: row.id,
    target_id: row.target_id,
    package_name: row.package_name,
    installed_version: row.installed_version,
    advisory_id: row.advisory_id,
    aliases,
    severity: row.severity,
    fixed_version: row.fixed_version,
    summary: row.summary,
    reference_url: row.reference_url,
  }
}

function mapTargetRow(
  row: TargetRow,
  latestScanMap: Map<number, ScanCountRow>,
  latestSuccessMap: Map<number, ScanCountRow>,
): DependencyTargetRecord {
  const latestScan = latestScanMap.get(row.id)
  const latestSuccessScan = latestSuccessMap.get(row.id)
  return {
    ...row,
    latest_scan: latestScan ? toScanSummary(latestScan) : null,
    latest_success_scan: latestSuccessScan ? toScanSummary(latestSuccessScan) : null,
  }
}

export function assertProjectExists(projectId: number): { id: number; archivedAt: string | null } {
  const project = getProjectById(projectId)
  return { id: project.id, archivedAt: project.archivedAt }
}

export function assertProjectModifiable(projectId: number): void {
  const project = assertProjectExists(projectId)
  if (project.archivedAt !== null) {
    throw new AppError('Cannot modify an archived project until it is restored', 400)
  }
}

export function listTargetsByProject(projectId: number): DependencyTargetRecord[] {
  assertProjectExists(projectId)
  const rows = db
    .prepare(
      'SELECT * FROM dependency_targets WHERE project_id = ? ORDER BY created_at ASC, id ASC',
    )
    .all(projectId) as TargetRow[]
  const targetIds = rows.map((row) => row.id)
  const latestScanMap = getLatestScanRowsByTargetIds(targetIds, false)
  const latestSuccessMap = getLatestScanRowsByTargetIds(targetIds, true)
  return rows.map((row) => mapTargetRow(row, latestScanMap, latestSuccessMap))
}

export function listTargetsByProjectIds(projectIds: number[]): DependencyTargetRecord[] {
  if (projectIds.length === 0) return []

  const placeholders = projectIds.map(() => '?').join(', ')
  const rows = db
    .prepare(
      `SELECT * FROM dependency_targets
       WHERE project_id IN (${placeholders})
       ORDER BY name ASC, id ASC`,
    )
    .all(...projectIds) as TargetRow[]

  if (rows.length === 0) return []

  const targetIds = rows.map((row) => row.id)
  const latestScanMap = getLatestScanRowsByTargetIds(targetIds, false)
  const latestSuccessMap = getLatestScanRowsByTargetIds(targetIds, true)
  return rows.map((row) => mapTargetRow(row, latestScanMap, latestSuccessMap))
}

export function listScheduledTargets(projectIds?: number[]): ScheduledDependencyTarget[] {
  if (projectIds !== undefined && projectIds.length === 0) {
    return []
  }

  if (projectIds !== undefined) {
    const placeholders = projectIds.map(() => '?').join(', ')
    return db
      .prepare(
        `SELECT id, project_id, schedule, last_scan_at, last_scan_status
         FROM dependency_targets
         WHERE schedule IN ('daily', 'weekly')
           AND project_id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...projectIds) as ScheduledDependencyTarget[]
  }

  return db
    .prepare(
      `SELECT id, project_id, schedule, last_scan_at, last_scan_status
       FROM dependency_targets
       WHERE schedule IN ('daily', 'weekly')
       ORDER BY id ASC`,
    )
    .all() as ScheduledDependencyTarget[]
}

export function getTargetById(targetId: number): DependencyTargetRecord {
  const row = db.prepare('SELECT * FROM dependency_targets WHERE id = ?').get(targetId) as
    TargetRow | undefined
  if (!row) {
    throw new AppError('Dependency target not found', 404)
  }
  const latestScanMap = getLatestScanRowsByTargetIds([row.id], false)
  const latestSuccessMap = getLatestScanRowsByTargetIds([row.id], true)
  return mapTargetRow(row, latestScanMap, latestSuccessMap)
}

export function getTargetSnapshot(targetId: number): DependencySnapshotResponse {
  const row = db.prepare('SELECT * FROM dependency_targets WHERE id = ?').get(targetId) as
    TargetRow | undefined
  if (!row) {
    throw new AppError('Dependency target not found', 404)
  }

  const scans = db
    .prepare('SELECT * FROM dependency_scans WHERE target_id = ? ORDER BY id DESC LIMIT ?')
    .all(targetId, MAX_SCAN_HISTORY_PER_TARGET) as DependencyScanRecord[]

  const latestScan = scans[0] ?? null
  const latestSuccessScan =
    scans.find((scan) => scan.status === 'success') ??
    (db
      .prepare(
        `SELECT * FROM dependency_scans
         WHERE target_id = ? AND status = 'success'
         ORDER BY id DESC
         LIMIT 1`,
      )
      .get(targetId) as DependencyScanRecord | undefined) ??
    null

  const target: DependencyTargetRecord = {
    ...row,
    latest_scan: latestScan ? toScanSummary(latestScan) : null,
    latest_success_scan: latestSuccessScan ? toScanSummary(latestSuccessScan) : null,
  }

  const pkgRows = db
    .prepare(
      `SELECT * FROM dependency_packages
       WHERE target_id = ?
       ORDER BY is_direct DESC, name ASC`,
    )
    .all(targetId) as PackageRow[]

  const vulnRows = db
    .prepare(
      `SELECT * FROM dependency_vulnerabilities
       WHERE target_id = ?
       ORDER BY
         CASE severity
           WHEN 'critical' THEN 0
           WHEN 'high' THEN 1
           WHEN 'medium' THEN 2
           WHEN 'low' THEN 3
           ELSE 4
         END,
         package_name ASC`,
    )
    .all(targetId) as VulnerabilityRow[]

  return {
    target,
    latest_scan: latestScan,
    latest_success_scan: latestSuccessScan,
    packages: pkgRows.map(mapPackageRow),
    vulnerabilities: vulnRows.map(mapVulnerabilityRow),
    scans,
  }
}
