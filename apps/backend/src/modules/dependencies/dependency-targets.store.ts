import { db } from '../../db.js'
import { config } from '../../config/index.js'
import { AppError } from '../../utils/app-error.js'
import { getProjectById } from '../projects/index.js'
import { resolveAndValidateLocalPath } from './local-path.js'
import type {
  CreateDependencyTargetInput,
  DependencyEcosystem,
  DependencyLockfileType,
  DependencyScanStatus,
  DependencyScanSummary,
  DependencySourceType,
  DependencyTargetRecord,
  DependencyTriggerType,
  UpdateDependencyTargetInput,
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

interface ScanSummaryRow {
  id: number
  status: DependencyScanStatus
  trigger_type: DependencyTriggerType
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

function getLatestScanSummaryForTarget(targetId: number): DependencyScanSummary | null {
  const row = db
    .prepare(
      `SELECT id, status, trigger_type, lockfile_type,
              total_packages, direct_packages,
              outdated_major, outdated_minor, outdated_patch,
              vuln_critical, vuln_high, vuln_medium, vuln_low,
              error_message, started_at, finished_at
       FROM dependency_scans
       WHERE target_id = ?
       ORDER BY id DESC
       LIMIT 1`,
    )
    .get(targetId) as ScanSummaryRow | undefined

  return row ?? null
}

function mapTargetRow(row: TargetRow): DependencyTargetRecord {
  return {
    ...row,
    latest_scan: getLatestScanSummaryForTarget(row.id),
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
     SET name = ?, ecosystem = ?, local_path = ?, subpath = ?, schedule = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    input.name ?? current.name,
    input.ecosystem ?? current.ecosystem,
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
