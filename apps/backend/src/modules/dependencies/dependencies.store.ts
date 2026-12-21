import { db } from '../../db.js'
import { config } from '../../config/index.js'
import { AppError } from '../../utils/app-error.js'
import { resolveAndValidateLocalPath } from './local-path.js'
import type {
  CreateDependencyTargetInput,
  DependencyEcosystem,
  DependencyPackageRecord,
  DependencyScanRecord,
  DependencyScanStatus,
  DependencyScanSummary,
  DependencySeverity,
  DependencySnapshotResponse,
  DependencySourceType,
  DependencyTargetRecord,
  DependencyTriggerType,
  DependencyUpdateType,
  DependencyVulnerabilityRecord,
  NodeLockfileType,
  SnapshotFilterQuery,
  UpdateDependencyTargetInput,
} from './dependencies.schemas.js'

const MAX_SCAN_HISTORY_PER_TARGET = 30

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

interface ScanRow {
  id: number
  target_id: number
  status: DependencyScanStatus
  trigger_type: DependencyTriggerType
  commit_sha: string | null
  lockfile_type: NodeLockfileType | null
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

export interface PackageInsertInput {
  name: string
  current_version: string
  latest_version: string | null
  update_type: DependencyUpdateType
  is_direct: boolean
  is_dev: boolean
  ecosystem: DependencyEcosystem
}

export interface VulnerabilityInsertInput {
  package_name: string
  installed_version: string
  advisory_id: string
  aliases: string[]
  severity: DependencySeverity
  fixed_version: string | null
  summary: string | null
  reference_url: string | null
}

export interface ScanSuccessCounts {
  lockfile_type: NodeLockfileType | null
  total_packages: number
  direct_packages: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
}

function mapScanSummary(row: ScanRow): DependencyScanSummary {
  return {
    id: row.id,
    status: row.status,
    trigger_type: row.trigger_type,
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

function mapScanRow(row: ScanRow): DependencyScanRecord {
  return {
    ...mapScanSummary(row),
    target_id: row.target_id,
    commit_sha: row.commit_sha,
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

function getLatestScanForTarget(targetId: number): ScanRow | undefined {
  return db
    .prepare('SELECT * FROM dependency_scans WHERE target_id = ? ORDER BY id DESC LIMIT 1')
    .get(targetId) as ScanRow | undefined
}

function mapTargetRow(row: TargetRow): DependencyTargetRecord {
  const latestScan = getLatestScanForTarget(row.id)
  return {
    ...row,
    latest_scan: latestScan ? mapScanSummary(latestScan) : null,
  }
}

export function assertProjectExists(projectId: number): { id: number; archived_at: string | null } {
  const project = db.prepare('SELECT id, archived_at FROM projects WHERE id = ?').get(projectId) as
    { id: number; archived_at: string | null } | undefined
  if (!project) {
    throw new AppError('Project not found', 404)
  }
  return project
}

export function assertProjectModifiable(projectId: number): void {
  const project = assertProjectExists(projectId)
  if (project.archived_at !== null) {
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
  return rows.map(mapTargetRow)
}

export function getTargetById(targetId: number): DependencyTargetRecord {
  const row = db.prepare('SELECT * FROM dependency_targets WHERE id = ?').get(targetId) as
    TargetRow | undefined
  if (!row) {
    throw new AppError('Dependency target not found', 404)
  }
  return mapTargetRow(row)
}

export function createTarget(
  projectId: number,
  input: CreateDependencyTargetInput,
  allowedRoots: string[] = config.dependencyLocalRoots,
): DependencyTargetRecord {
  assertProjectModifiable(projectId)
  resolveAndValidateLocalPath(input.local_path, input.subpath, allowedRoots)

  const now = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO dependency_targets (
         project_id, name, source_type, ecosystem, local_path, subpath, schedule, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      projectId,
      input.name,
      input.source_type,
      input.ecosystem,
      input.local_path,
      input.subpath ?? null,
      input.schedule,
      now,
      now,
    )

  return getTargetById(Number(info.lastInsertRowid))
}

export function updateTarget(
  targetId: number,
  input: UpdateDependencyTargetInput,
  allowedRoots: string[] = config.dependencyLocalRoots,
): DependencyTargetRecord {
  const current = db.prepare('SELECT * FROM dependency_targets WHERE id = ?').get(targetId) as
    TargetRow | undefined
  if (!current) {
    throw new AppError('Dependency target not found', 404)
  }

  assertProjectModifiable(current.project_id)

  const nextLocalPath = input.local_path ?? current.local_path
  const nextSubpath = input.subpath !== undefined ? input.subpath : current.subpath
  if (current.source_type === 'local' && nextLocalPath) {
    resolveAndValidateLocalPath(nextLocalPath, nextSubpath, allowedRoots)
  }

  const now = new Date().toISOString()
  db.prepare(
    `UPDATE dependency_targets
     SET name = ?, local_path = ?, subpath = ?, schedule = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    input.name ?? current.name,
    nextLocalPath,
    nextSubpath ?? null,
    input.schedule ?? current.schedule,
    now,
    targetId,
  )

  return getTargetById(targetId)
}

export function deleteTarget(targetId: number): void {
  const current = db
    .prepare('SELECT id, project_id FROM dependency_targets WHERE id = ?')
    .get(targetId) as { id: number; project_id: number } | undefined
  if (!current) {
    throw new AppError('Dependency target not found', 404)
  }
  assertProjectModifiable(current.project_id)
  db.prepare('DELETE FROM dependency_targets WHERE id = ?').run(targetId)
}

export function createRunningScan(
  targetId: number,
  triggerType: DependencyTriggerType,
): DependencyScanRecord {
  const startedAt = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO dependency_scans (target_id, status, trigger_type, started_at)
       VALUES (?, 'running', ?, ?)`,
    )
    .run(targetId, triggerType, startedAt)

  const row = db
    .prepare('SELECT * FROM dependency_scans WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as ScanRow
  return mapScanRow(row)
}

function pruneOldScans(targetId: number): void {
  db.prepare(
    `DELETE FROM dependency_scans
     WHERE target_id = ?
       AND id NOT IN (
         SELECT id FROM dependency_scans
         WHERE target_id = ?
         ORDER BY id DESC
         LIMIT ?
       )`,
  ).run(targetId, targetId, MAX_SCAN_HISTORY_PER_TARGET)
}

export function completeScanSuccess(
  targetId: number,
  scanId: number,
  counts: ScanSuccessCounts,
  packages: PackageInsertInput[],
  vulnerabilities: VulnerabilityInsertInput[],
): DependencyScanRecord {
  const finishedAt = new Date().toISOString()

  return db.transaction(() => {
    db.prepare('DELETE FROM dependency_packages WHERE target_id = ?').run(targetId)
    db.prepare('DELETE FROM dependency_vulnerabilities WHERE target_id = ?').run(targetId)

    const insertPkg = db.prepare(
      `INSERT INTO dependency_packages (
         target_id, name, current_version, latest_version, update_type, is_direct, is_dev, ecosystem
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    for (const pkg of packages) {
      insertPkg.run(
        targetId,
        pkg.name,
        pkg.current_version,
        pkg.latest_version,
        pkg.update_type,
        pkg.is_direct ? 1 : 0,
        pkg.is_dev ? 1 : 0,
        pkg.ecosystem,
      )
    }

    const insertVuln = db.prepare(
      `INSERT INTO dependency_vulnerabilities (
         target_id, package_name, installed_version, advisory_id, aliases_json, severity, fixed_version, summary, reference_url
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    for (const vuln of vulnerabilities) {
      insertVuln.run(
        targetId,
        vuln.package_name,
        vuln.installed_version,
        vuln.advisory_id,
        JSON.stringify(vuln.aliases),
        vuln.severity,
        vuln.fixed_version,
        vuln.summary,
        vuln.reference_url,
      )
    }

    db.prepare(
      `UPDATE dependency_scans
       SET status = 'success',
           lockfile_type = ?,
           total_packages = ?,
           direct_packages = ?,
           outdated_major = ?,
           outdated_minor = ?,
           outdated_patch = ?,
           vuln_critical = ?,
           vuln_high = ?,
           vuln_medium = ?,
           vuln_low = ?,
           error_message = NULL,
           finished_at = ?
       WHERE id = ?`,
    ).run(
      counts.lockfile_type,
      counts.total_packages,
      counts.direct_packages,
      counts.outdated_major,
      counts.outdated_minor,
      counts.outdated_patch,
      counts.vuln_critical,
      counts.vuln_high,
      counts.vuln_medium,
      counts.vuln_low,
      finishedAt,
      scanId,
    )

    db.prepare(
      `UPDATE dependency_targets
       SET last_scan_at = ?, last_scan_status = 'success', updated_at = ?
       WHERE id = ?`,
    ).run(finishedAt, finishedAt, targetId)

    pruneOldScans(targetId)

    const row = db.prepare('SELECT * FROM dependency_scans WHERE id = ?').get(scanId) as ScanRow
    return mapScanRow(row)
  })()
}

export function completeScanFailure(
  targetId: number,
  scanId: number,
  errorMessage: string,
): DependencyScanRecord {
  const finishedAt = new Date().toISOString()

  return db.transaction(() => {
    db.prepare(
      `UPDATE dependency_scans
       SET status = 'failed', error_message = ?, finished_at = ?
       WHERE id = ?`,
    ).run(errorMessage, finishedAt, scanId)

    db.prepare(
      `UPDATE dependency_targets
       SET last_scan_at = ?, last_scan_status = 'failed', updated_at = ?
       WHERE id = ?`,
    ).run(finishedAt, finishedAt, targetId)

    pruneOldScans(targetId)

    const row = db.prepare('SELECT * FROM dependency_scans WHERE id = ?').get(scanId) as ScanRow
    return mapScanRow(row)
  })()
}

export function getTargetSnapshot(
  targetId: number,
  filters: SnapshotFilterQuery = {},
): DependencySnapshotResponse {
  const target = getTargetById(targetId)

  const scanRows = db
    .prepare('SELECT * FROM dependency_scans WHERE target_id = ? ORDER BY id DESC LIMIT ?')
    .all(targetId, MAX_SCAN_HISTORY_PER_TARGET) as ScanRow[]

  const pkgClauses: string[] = ['target_id = ?']
  const pkgParams: unknown[] = [targetId]

  if (filters.search) {
    pkgClauses.push('LOWER(name) LIKE ?')
    pkgParams.push(`%${filters.search.toLowerCase()}%`)
  }
  if (filters.update_type === 'outdated') {
    pkgClauses.push("update_type IN ('major', 'minor', 'patch')")
  } else if (filters.update_type) {
    pkgClauses.push('update_type = ?')
    pkgParams.push(filters.update_type)
  }
  if (filters.is_dev === 'true') {
    pkgClauses.push('is_dev = 1')
  } else if (filters.is_dev === 'false') {
    pkgClauses.push('is_dev = 0')
  }

  const pkgRows = db
    .prepare(
      `SELECT * FROM dependency_packages
       WHERE ${pkgClauses.join(' AND ')}
       ORDER BY is_direct DESC, name ASC`,
    )
    .all(...pkgParams) as PackageRow[]

  const vulnClauses: string[] = ['target_id = ?']
  const vulnParams: unknown[] = [targetId]

  if (filters.search) {
    vulnClauses.push(
      "(LOWER(package_name) LIKE ? OR LOWER(advisory_id) LIKE ? OR LOWER(COALESCE(summary, '')) LIKE ?)",
    )
    const term = `%${filters.search.toLowerCase()}%`
    vulnParams.push(term, term, term)
  }
  if (filters.severity) {
    vulnClauses.push('severity = ?')
    vulnParams.push(filters.severity)
  }

  const vulnRows = db
    .prepare(
      `SELECT * FROM dependency_vulnerabilities
       WHERE ${vulnClauses.join(' AND ')}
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
    .all(...vulnParams) as VulnerabilityRow[]

  const scans = scanRows.map(mapScanRow)

  return {
    target,
    latest_scan: scans[0] ?? null,
    packages: pkgRows.map(mapPackageRow),
    vulnerabilities: vulnRows.map(mapVulnerabilityRow),
    scans,
  }
}
