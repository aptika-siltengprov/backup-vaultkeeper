import crypto from 'node:crypto'
import { config } from '../../../config/index.js'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import {
  createBackupJobSchema,
  updateBackupJobStatusSchema,
  type BackupJob,
} from './backup-jobs.schemas.js'
import { allowedTransitions } from './backup-jobs.domain.js'
import { parseOrThrow } from '../../../utils/validation.js'

const TRIGGERED_TIMEOUT_MS = 30_000

type SweepCleanupListener = (expired: SweptExpiredJob[]) => void
let sweepCleanupListener: SweepCleanupListener | null = null

export function registerSweepCleanupListener(listener: SweepCleanupListener): void {
  sweepCleanupListener = listener
}

export function getJobById(
  id: string,
): (BackupJob & { project_id?: number | null; project_name?: string | null }) | null {
  const row = db
    .prepare(
      `
      SELECT bj.id, bj.app_id, bj.project_id, p.name as project_name,
             bj.storage_target_id, bj.triggered_by, bj.status, bj.triggered_at,
             bj.started_at, bj.completed_at, bj.bytes_uploaded, bj.duration_seconds, bj.error_message, bj.failure_reason,
             bj.file_name, bj.file_path, bj.sha256, bj.callback_url, bj.lease_expires_at, bj.created_at, bj.updated_at
      FROM backup_jobs bj
      LEFT JOIN projects p ON bj.project_id = p.id
      WHERE bj.id = ?
    `,
    )
    .get(id) as
    (BackupJob & { project_id?: number | null; project_name?: string | null }) | undefined

  return row ?? null
}

export function listBackupJobsForApp(
  projectId: number,
): (BackupJob & { storage_target_name: string })[] {
  const project = db
    .prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL')
    .get(projectId)
  if (!project) {
    throw new AppError('Project not found', 404)
  }

  return db
    .prepare(
      `
      SELECT bj.id, bj.app_id, bj.project_id, bj.storage_target_id, bj.triggered_by, bj.status, bj.triggered_at,
             bj.started_at, bj.completed_at, bj.bytes_uploaded, bj.duration_seconds, bj.error_message, bj.failure_reason,
             bj.file_name, bj.file_path, bj.sha256, bj.callback_url, bj.lease_expires_at, bj.created_at, bj.updated_at,
             COALESCE(st.name, 'Unknown Target') as storage_target_name
      FROM backup_jobs bj
      LEFT JOIN storage_targets st ON bj.storage_target_id = st.id
      WHERE bj.project_id = ?
      ORDER BY bj.triggered_at DESC
    `,
    )
    .all(projectId) as (BackupJob & { storage_target_name: string })[]
}

export interface SweptExpiredJob {
  id: string
  storage_target_id: number
  project_id: number | null
  app_id: number | null
  status: string
  failure_reason: string | null
  triggered_by: string
  error_message: string | null
}

export function sweepExpiredJobsReturning(projectOrAppId?: number): SweptExpiredJob[] {
  const now = new Date().toISOString()
  const triggeredCutoff = new Date(Date.now() - TRIGGERED_TIMEOUT_MS).toISOString()
  const maxRuntimeCutoff = new Date(
    Date.now() - config.backupJobMaxRuntimeHours * 3_600_000,
  ).toISOString()
  const scopeClause = projectOrAppId !== undefined ? '(project_id = ? OR app_id = ?) AND ' : ''
  const scopeParams = projectOrAppId !== undefined ? [projectOrAppId, projectOrAppId] : []

  const expired1 = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'failed', error_message = 'Job timed out', failure_reason = 'startup_timeout', completed_at = ?, updated_at = ?
       WHERE ${scopeClause}status = 'triggered' AND triggered_at < ?
       RETURNING id, storage_target_id, project_id, app_id, status, failure_reason, triggered_by, error_message`,
    )
    .all(now, now, ...scopeParams, triggeredCutoff) as SweptExpiredJob[]
  const expired2 = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'failed', error_message = 'Job lease expired', failure_reason = 'lease_expired', completed_at = ?, updated_at = ?
       WHERE ${scopeClause}status = 'in_progress'
         AND ((lease_expires_at IS NOT NULL AND lease_expires_at < ?)
           OR (started_at IS NOT NULL AND started_at < ?))
       RETURNING id, storage_target_id, project_id, app_id, status, failure_reason, triggered_by, error_message`,
    )
    .all(now, now, ...scopeParams, now, maxRuntimeCutoff) as SweptExpiredJob[]

  return [...expired1, ...expired2]
}

export function sweepExpiredJobs(projectOrAppId?: number): number {
  const expired = sweepExpiredJobsReturning(projectOrAppId)
  if (expired.length > 0 && sweepCleanupListener) {
    sweepCleanupListener(expired)
  }
  return expired.length
}

export function getActiveJobForProject(
  projectOrAppId: number,
): (BackupJob & { project_id?: number | null; project_name?: string | null }) | null {
  sweepExpiredJobs(projectOrAppId)

  const row = db
    .prepare(
      `
      SELECT bj.id, bj.app_id, bj.project_id, p.name as project_name,
             bj.storage_target_id, bj.triggered_by, bj.status, bj.triggered_at,
             bj.started_at, bj.completed_at, bj.bytes_uploaded, bj.duration_seconds, bj.error_message, bj.failure_reason,
             bj.file_name, bj.file_path, bj.sha256, bj.callback_url, bj.lease_expires_at, bj.created_at, bj.updated_at
      FROM backup_jobs bj
      LEFT JOIN projects p ON bj.project_id = p.id
      WHERE (bj.project_id = ? OR bj.app_id = ?) AND bj.status IN ('triggered', 'in_progress')
      LIMIT 1
    `,
    )
    .get(projectOrAppId, projectOrAppId) as
    (BackupJob & { project_id?: number | null; project_name?: string | null }) | undefined

  return row ?? null
}

export function getJobByIdempotencyKey(
  projectId: number,
  idempotencyKey: string,
): (BackupJob & { project_id?: number | null; project_name?: string | null }) | null {
  const row = db
    .prepare(
      `
      SELECT bj.id, bj.app_id, bj.project_id, p.name as project_name,
             bj.storage_target_id, bj.triggered_by, bj.status, bj.triggered_at,
             bj.started_at, bj.completed_at, bj.bytes_uploaded, bj.duration_seconds, bj.error_message, bj.failure_reason,
             bj.file_name, bj.file_path, bj.sha256, bj.callback_url, bj.lease_expires_at, bj.created_at, bj.updated_at
      FROM backup_jobs bj
      LEFT JOIN projects p ON bj.project_id = p.id
      WHERE bj.project_id = ? AND bj.idempotency_key = ?
      LIMIT 1
    `,
    )
    .get(projectId, idempotencyKey) as
    (BackupJob & { project_id?: number | null; project_name?: string | null }) | undefined

  return row ?? null
}

export function hasActiveJob(projectOrAppId: number): boolean {
  return getActiveJobForProject(projectOrAppId) !== null
}

export function rejectInFlightJobsForProject(
  projectId: number,
): Array<{ id: string; storage_target_id: number }> {
  const now = new Date().toISOString()
  return db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'rejected', error_message = 'Project archived', failure_reason = 'cancelled', completed_at = ?, updated_at = ?
       WHERE project_id = ? AND status IN ('triggered', 'in_progress')
       RETURNING id, storage_target_id`,
    )
    .all(now, now, projectId) as Array<{ id: string; storage_target_id: number }>
}

export function createJob(input: Record<string, unknown>): BackupJob {
  const data = parseOrThrow(createBackupJobSchema, input)

  if (data.project_id) {
    const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(data.project_id)
    if (!project) {
      throw new AppError('Project not found', 404)
    }
  } else if (data.app_id) {
    const app = db.prepare('SELECT id FROM projects WHERE id = ?').get(data.app_id)
    if (!app) {
      throw new AppError('Project not found', 404)
    }
  } else {
    throw new AppError('project_id or app_id is required', 400)
  }

  const target = db
    .prepare('SELECT id, status, deleted_at FROM storage_targets WHERE id = ?')
    .get(data.storage_target_id) as
    { id: number; status: string; deleted_at: string | null } | undefined

  if (!target || target.deleted_at !== null) {
    throw new AppError('Storage target not found', 400)
  }

  if (target.status !== 'active') {
    throw new AppError('Storage target is inactive', 400)
  }

  const now = new Date().toISOString()
  const triggeredAt = data.triggered_at ?? now

  if (['triggered', 'in_progress'].includes(data.status)) {
    const activeCheckId = data.project_id ?? data.app_id!
    const activeJob = getActiveJobForProject(activeCheckId)
    if (activeJob) {
      throw new AppError('A backup is already in progress for this Project', 409, true, undefined, {
        job_id: activeJob.id,
      })
    }
  }

  const jobId = data.id ?? `bk_${crypto.randomBytes(16).toString('hex')}`

  db.prepare(
    `
    INSERT INTO backup_jobs (
      id, app_id, project_id, storage_target_id, triggered_by, status,
      triggered_at, started_at, completed_at, bytes_uploaded,
      duration_seconds, error_message, failure_reason, file_name, file_path,
      callback_url, lease_expires_at, idempotency_key, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
  `,
  ).run(
    jobId,
    data.app_id ?? null,
    data.project_id ?? null,
    data.storage_target_id,
    data.triggered_by,
    data.status,
    triggeredAt,
    data.started_at ?? null,
    data.completed_at ?? null,
    data.bytes_uploaded ?? null,
    data.duration_seconds ?? null,
    data.error_message ?? null,
    data.failure_reason ?? null,
    data.file_name ?? null,
    data.file_path ?? null,
    data.callback_url ?? null,
    data.lease_expires_at ?? null,
    data.idempotency_key ?? null,
    now,
    now,
  )

  return getJobById(jobId)!
}

export function updateStatus(
  id: string,
  newStatus: string,
  metadata?: Record<string, unknown>,
): BackupJob {
  const payload = parseOrThrow(updateBackupJobStatusSchema, {
    status: newStatus,
    ...metadata,
  })

  const job = getJobById(id)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }

  const currentStatus = job.status
  const allowed = allowedTransitions[currentStatus]
  if (!allowed || !allowed.includes(payload.status)) {
    throw new AppError(
      `Invalid status transition from '${currentStatus}' to '${payload.status}'`,
      400,
    )
  }

  const now = new Date().toISOString()
  const setClauses: string[] = ['status = ?', 'updated_at = ?']
  const values: unknown[] = [payload.status, now]

  if (metadata) {
    if ('started_at' in metadata) {
      setClauses.push('started_at = ?')
      values.push(payload.started_at ?? null)
    }
    if ('completed_at' in metadata) {
      setClauses.push('completed_at = ?')
      values.push(payload.completed_at ?? null)
    }
    if ('bytes_uploaded' in metadata) {
      setClauses.push('bytes_uploaded = ?')
      values.push(payload.bytes_uploaded ?? null)
    }
    if ('duration_seconds' in metadata) {
      setClauses.push('duration_seconds = ?')
      values.push(payload.duration_seconds ?? null)
    }
    if ('error_message' in metadata) {
      setClauses.push('error_message = ?')
      values.push(payload.error_message ?? null)
    }
    if ('failure_reason' in metadata) {
      setClauses.push('failure_reason = ?')
      values.push(payload.failure_reason ?? null)
    }
    if ('file_name' in metadata) {
      setClauses.push('file_name = ?')
      values.push(payload.file_name ?? null)
    }
    if ('file_path' in metadata) {
      setClauses.push('file_path = ?')
      values.push(payload.file_path ?? null)
    }
    if ('sha256' in metadata) {
      setClauses.push('sha256 = ?')
      values.push((payload as { sha256?: string | null }).sha256 ?? null)
    }
  }

  values.push(id)

  db.prepare(
    `
    UPDATE backup_jobs
    SET ${setClauses.join(', ')}
    WHERE id = ?
  `,
  ).run(...values)

  const updated = getJobById(id)
  if (!updated) throw new AppError('Failed to retrieve updated job', 500)
  return updated
}

export function rejectActiveForApp(appId: number): number {
  const now = new Date().toISOString()
  const result = db
    .prepare(
      `UPDATE backup_jobs
     SET status = 'rejected', error_message = 'App was deleted', failure_reason = 'cancelled', updated_at = ?
     WHERE app_id = ? AND status IN ('triggered', 'in_progress')`,
    )
    .run(now, appId)
  return result.changes
}
