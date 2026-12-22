import { db } from '../../db.js'
import { config } from '../../config/index.js'
import { AppError } from '../../utils/app-error.js'
import { getProjectById } from '../projects/index.js'
import { assertGitCredentialMatchesRepoUrl } from './git-origin.js'
import { getGitCredentialById } from './git-credentials.store.js'
import { validateGitBranch, validateGitRepoUrl, validateGitSubpath } from './git-source-fetcher.js'
import { resolveAndValidateLocalPath } from './safe-file-read.js'
import type {
  CreateDependencyTargetInput,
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
  UpdateDependencyTargetInput,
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

function validateTargetSourceFields(
  fields: {
    source_type: DependencySourceType
    local_path: string | null
    repo_url: string | null
    branch: string | null
    git_credential_id: number | null
    subpath: string | null
  },
  allowedRoots: string[],
): {
  local_path: string | null
  repo_url: string | null
  branch: string | null
  git_credential_id: number | null
  subpath: string | null
} {
  if (fields.source_type === 'local') {
    if (!fields.local_path) {
      throw new AppError('Local path is required for local dependency targets', 400)
    }
    resolveAndValidateLocalPath(fields.local_path, fields.subpath, allowedRoots)
    return {
      local_path: fields.local_path,
      repo_url: null,
      branch: null,
      git_credential_id: null,
      subpath: fields.subpath,
    }
  }

  if (!fields.repo_url) {
    throw new AppError('Repository URL is required for git dependency targets', 400)
  }
  const validatedRepoUrl = validateGitRepoUrl(fields.repo_url)
  const validatedBranch = validateGitBranch(fields.branch)
  const cleanSubpath = validateGitSubpath(fields.subpath)
  if (fields.git_credential_id !== null) {
    const credential = getGitCredentialById(fields.git_credential_id)
    assertGitCredentialMatchesRepoUrl(validatedRepoUrl, credential.allowed_origin)
  }
  return {
    local_path: null,
    repo_url: validatedRepoUrl,
    branch: validatedBranch,
    git_credential_id: fields.git_credential_id,
    subpath: cleanSubpath,
  }
}

export function createTarget(
  projectId: number,
  input: CreateDependencyTargetInput,
  allowedRoots: string[] = config.dependencyLocalRoots,
): DependencyTargetRecord {
  assertProjectModifiable(projectId)
  const normalized = validateTargetSourceFields(
    {
      source_type: input.source_type,
      local_path: input.local_path ?? null,
      repo_url: input.repo_url ?? null,
      branch: input.branch ?? null,
      git_credential_id: input.git_credential_id ?? null,
      subpath: input.subpath ?? null,
    },
    allowedRoots,
  )

  const now = new Date().toISOString()
  const info = db
    .prepare(
      `INSERT INTO dependency_targets (
         project_id, name, source_type, ecosystem, repo_url, branch, git_credential_id,
         local_path, subpath, schedule, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      projectId,
      input.name,
      input.source_type,
      input.ecosystem,
      normalized.repo_url,
      normalized.branch,
      normalized.git_credential_id,
      normalized.local_path,
      normalized.subpath,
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

  const nextEcosystem = input.ecosystem ?? current.ecosystem
  const nextSourceType = input.source_type ?? current.source_type
  const normalized = validateTargetSourceFields(
    {
      source_type: nextSourceType,
      local_path: input.local_path !== undefined ? input.local_path : current.local_path,
      repo_url: input.repo_url !== undefined ? input.repo_url : current.repo_url,
      branch: input.branch !== undefined ? input.branch : current.branch,
      git_credential_id:
        input.git_credential_id !== undefined ? input.git_credential_id : current.git_credential_id,
      subpath: input.subpath !== undefined ? input.subpath : current.subpath,
    },
    allowedRoots,
  )

  const sourceOrEcosystemChanged =
    nextEcosystem !== current.ecosystem ||
    nextSourceType !== current.source_type ||
    normalized.repo_url !== current.repo_url ||
    normalized.branch !== current.branch ||
    normalized.local_path !== current.local_path ||
    normalized.subpath !== current.subpath

  const now = new Date().toISOString()
  db.transaction(() => {
    if (sourceOrEcosystemChanged) {
      const running = db
        .prepare(
          "SELECT id FROM dependency_scans WHERE target_id = ? AND status = 'running' LIMIT 1",
        )
        .get(targetId) as { id: number } | undefined
      if (running) {
        throw new AppError('Cannot change target source or ecosystem while a scan is running', 409)
      }

      db.prepare('DELETE FROM dependency_packages WHERE target_id = ?').run(targetId)
      db.prepare('DELETE FROM dependency_vulnerabilities WHERE target_id = ?').run(targetId)
    }

    db.prepare(
      `UPDATE dependency_targets
       SET name = ?, source_type = ?, ecosystem = ?, repo_url = ?, branch = ?,
           git_credential_id = ?, local_path = ?, subpath = ?, schedule = ?,
           last_scan_at = CASE WHEN ? THEN NULL ELSE last_scan_at END,
           last_scan_status = CASE WHEN ? THEN NULL ELSE last_scan_status END,
           updated_at = ?
       WHERE id = ?`,
    ).run(
      input.name ?? current.name,
      nextSourceType,
      nextEcosystem,
      normalized.repo_url,
      normalized.branch,
      normalized.git_credential_id,
      normalized.local_path,
      normalized.subpath,
      input.schedule ?? current.schedule,
      sourceOrEcosystemChanged ? 1 : 0,
      sourceOrEcosystemChanged ? 1 : 0,
      now,
      targetId,
    )
  })()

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
