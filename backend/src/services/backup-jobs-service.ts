import crypto from 'node:crypto'
import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { AppError } from '../utils/app-error.js'
import { config } from '../config/index.js'
import { getDecryptedTriggerToken } from './apps-service.js'
import { sendTrigger } from './trigger-sender.js'
import {
  createBackupJobSchema,
  updateBackupJobStatusSchema,
  type BackupJob,
} from '../types/backup-jobs-schemas.js'
import { parseOrThrow } from '../utils/validation.js'

const allowedTransitions: Record<string, string[]> = {
  triggered: ['in_progress', 'rejected', 'failed'],
  in_progress: ['success', 'failed'],
}

const TRIGGERED_TIMEOUT_MS = 30_000

/**
 * Creates a new backup job record in the database.
 * Enforces app/target existence and checks concurrency guard for active jobs.
 */
export function createJob(input: Record<string, unknown>): BackupJob {
  const data = parseOrThrow(createBackupJobSchema, input)

  // Verify App exists and is not soft-deleted
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(data.app_id)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  // Verify Storage Target exists and is not soft-deleted
  const target = db
    .prepare('SELECT id FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(data.storage_target_id)
  if (!target) {
    throw new AppError('Storage target not found', 404)
  }

  // Concurrency Guard: only one active job (triggered or in_progress) allowed at a time
  if (data.status === 'triggered' || data.status === 'in_progress') {
    if (hasActiveJob(data.app_id)) {
      throw new AppError('An active backup job already exists for this app', 409)
    }
  }

  const id = data.id ?? `bk_${crypto.randomBytes(16).toString('hex')}`
  const now = new Date().toISOString()

  db.prepare(
    `
    INSERT INTO backup_jobs (
      id, app_id, storage_target_id, triggered_by, status, triggered_at,
      started_at, completed_at, bytes_uploaded, duration_seconds, error_message,
      file_name, file_path, callback_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    id,
    data.app_id,
    data.storage_target_id,
    data.triggered_by,
    data.status,
    data.triggered_at || now,
    data.started_at ?? null,
    data.completed_at ?? null,
    data.bytes_uploaded ?? null,
    data.duration_seconds ?? null,
    data.error_message ?? null,
    data.file_name ?? null,
    data.file_path ?? null,
    data.callback_url ?? null,
    now,
    now,
  )

  const created = getJobById(id)
  if (!created) {
    throw new AppError('Failed to retrieve created backup job', 500)
  }

  return created
}

/**
 * Retrieves a single backup job by its ID.
 */
export function getJobById(id: string): BackupJob | null {
  const row = db
    .prepare(
      `
      SELECT id, app_id, storage_target_id, triggered_by, status, triggered_at,
             started_at, completed_at, bytes_uploaded, duration_seconds, error_message,
             file_name, file_path, callback_url, created_at, updated_at
      FROM backup_jobs
      WHERE id = ?
    `,
    )
    .get(id) as BackupJob | undefined

  return row ?? null
}

/**
 * Lists all backup jobs for a specific App, sorted by triggered_at DESC.
 * Enforces that the App exists and is not soft-deleted.
 * Includes the Storage Target's name.
 * TODO: Implement cursor-based pagination (limit/cursor) when Apps accumulate significant history.
 */
export function listBackupJobsForApp(
  appId: number,
): (BackupJob & { storage_target_name: string })[] {
  // Verify App exists and is not soft-deleted
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(appId)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  const rows = db
    .prepare(
      `
      SELECT bj.id, bj.app_id, bj.storage_target_id, bj.triggered_by, bj.status, bj.triggered_at,
             bj.started_at, bj.completed_at, bj.bytes_uploaded, bj.duration_seconds, bj.error_message,
             bj.file_name, bj.file_path, bj.callback_url, bj.created_at, bj.updated_at,
             COALESCE(st.name, 'Unknown Target') as storage_target_name
      FROM backup_jobs bj
      LEFT JOIN storage_targets st ON bj.storage_target_id = st.id
      WHERE bj.app_id = ?
      ORDER BY bj.triggered_at DESC
    `,
    )
    .all(appId) as (BackupJob & { storage_target_name: string })[]

  return rows
}

/**
 * Creates a backup job triggered by the scheduler.
 * If the App has an active job, creates a rejected record instead of throwing.
 */
export function scheduleBackup(appId: number, storageTargetId: number): BackupJob {
  // Verify App exists and is not soft-deleted
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(appId)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  // Verify Storage Target exists and is not soft-deleted
  const target = db
    .prepare('SELECT id FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(storageTargetId)
  if (!target) {
    throw new AppError('Storage target not found', 404)
  }

  if (hasActiveJob(appId)) {
    return createJob({
      app_id: appId,
      storage_target_id: storageTargetId,
      triggered_by: 'scheduled',
      status: 'rejected',
      error_message: 'Scheduled backup skipped: another backup job is already in progress',
      completed_at: new Date().toISOString(),
    })
  }

  return createJob({
    app_id: appId,
    storage_target_id: storageTargetId,
    triggered_by: 'scheduled',
    status: 'triggered',
  })
}

/**
 * Expires triggered jobs that have exceeded the timeout (30s).
 * Marks them as rejected with 'Job timed out'.
 */
export function expireStaleTriggeredJobs(appId: number): number {
  const cutoff = new Date(Date.now() - TRIGGERED_TIMEOUT_MS).toISOString()
  const now = new Date().toISOString()
  const result = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'rejected', error_message = 'Job timed out', completed_at = ?, updated_at = ?
       WHERE app_id = ? AND status = 'triggered' AND triggered_at < ?`,
    )
    .run(now, now, appId, cutoff)
  return result.changes
}

/**
 * Checks if there is any active job ('triggered' or 'in_progress') for the App.
 * Automatically expires stale triggered jobs before checking.
 */
export function hasActiveJob(appId: number): boolean {
  expireStaleTriggeredJobs(appId)

  const row = db
    .prepare(
      `
      SELECT id FROM backup_jobs
      WHERE app_id = ? AND status IN ('triggered', 'in_progress')
      LIMIT 1
    `,
    )
    .get(appId)

  return !!row
}

function triggerBackupJob(
  appId: number,
  storageTargetId?: number,
): { job: BackupJob; appUrl: string; triggerToken: string; callbackUrl: string } {
  const doTrigger = db.transaction(() => {
    // Validate App exists and is not soft-deleted
    const app = db
      .prepare(
        'SELECT id, url, default_storage_target_id FROM apps WHERE id = ? AND deleted_at IS NULL',
      )
      .get(appId) as
      | { id: number; url: string; default_storage_target_id: number | null }
      | undefined

    if (!app) {
      throw new AppError('App not found', 404)
    }

    // Resolve Storage Target
    const resolvedTargetId = storageTargetId ?? app.default_storage_target_id
    if (!resolvedTargetId) {
      throw new AppError('No storage target specified and App has no default storage target', 400)
    }

    // Validate Storage Target exists, is not soft-deleted, and is active
    const target = db
      .prepare('SELECT id, status, deleted_at FROM storage_targets WHERE id = ?')
      .get(resolvedTargetId) as
      | { id: number; status: string; deleted_at: string | null }
      | undefined

    if (!target || target.deleted_at !== null || target.status !== 'active') {
      throw new AppError('Storage target not found or is inactive', 400)
    }

    // Concurrency guard
    if (hasActiveJob(appId)) {
      throw new AppError('A backup is already in progress for this App', 409)
    }

    // Get decrypted trigger token
    const triggerToken = getDecryptedTriggerToken(appId)
    if (!triggerToken) {
      throw new AppError('App has no trigger token configured', 400)
    }

    // Generate ID and construct callback URL atomically
    const jobId = `bk_${crypto.randomBytes(16).toString('hex')}`
    const origin = new URL(config.betterAuthUrl).origin
    const callbackUrl = `${origin}/api/backup-jobs/${jobId}/result`
    logger.debug('Trigger callback URL: %s', callbackUrl)

    // Create the job with callback_url set in a single insert
    const job = createJob({
      id: jobId,
      app_id: appId,
      storage_target_id: resolvedTargetId,
      triggered_by: 'manual',
      status: 'triggered',
      callback_url: callbackUrl,
    })

    return { job, appUrl: app.url, triggerToken, callbackUrl }
  })

  return doTrigger()
}

export async function triggerManual(appId: number, storageTargetId?: number): Promise<BackupJob> {
  const { job, appUrl, triggerToken, callbackUrl } = triggerBackupJob(appId, storageTargetId)

  const result = await sendTrigger(appUrl, triggerToken, job.id, callbackUrl, job.storage_target_id)

  if (!result.success) {
    updateStatus(job.id, 'rejected', {
      error_message: result.error || `App returned ${result.status}`,
    })
    const updatedJob = getJobById(job.id)
    if (!updatedJob) {
      throw new AppError('Failed to retrieve updated backup job', 500)
    }
    return updatedJob
  }

  return job
}

/**
 * Triggers a scheduled backup for an App.
 * Uses the App's default storage target and trigger token.
 * Handles concurrency via scheduleBackup (creates rejected job if active job exists).
 * Sends the outbound webhook to the App if the job was created as 'triggered'.
 */
export async function triggerScheduled(appId: number): Promise<BackupJob> {
  const app = db
    .prepare(
      'SELECT id, url, default_storage_target_id FROM apps WHERE id = ? AND deleted_at IS NULL',
    )
    .get(appId) as { id: number; url: string; default_storage_target_id: number | null } | undefined

  if (!app) {
    throw new AppError('App not found', 404)
  }

  if (!app.default_storage_target_id) {
    throw new AppError('App has no default storage target', 400)
  }

  const job = scheduleBackup(appId, app.default_storage_target_id)

  if (job.status === 'rejected') {
    return job
  }

  const triggerToken = getDecryptedTriggerToken(appId)
  if (!triggerToken) {
    updateStatus(job.id, 'rejected', {
      error_message: 'App has no trigger token configured',
    })
    const updatedJob = getJobById(job.id)
    if (!updatedJob) {
      throw new AppError('Failed to retrieve updated backup job', 500)
    }
    return updatedJob
  }

  const origin = new URL(config.betterAuthUrl).origin
  const callbackUrl = `${origin}/api/backup-jobs/${job.id}/result`

  const result = await sendTrigger(
    app.url,
    triggerToken,
    job.id,
    callbackUrl,
    job.storage_target_id,
  )

  if (!result.success) {
    updateStatus(job.id, 'rejected', {
      error_message: result.error || `App returned ${result.status}`,
    })
    const updatedJob = getJobById(job.id)
    if (!updatedJob) {
      throw new AppError('Failed to retrieve updated backup job', 500)
    }
    return updatedJob
  }

  return getJobById(job.id)!
}

/**
 * Updates status and optional metadata fields, enforcing state transitions.
 */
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
    if ('file_name' in metadata) {
      setClauses.push('file_name = ?')
      values.push(payload.file_name ?? null)
    }
    if ('file_path' in metadata) {
      setClauses.push('file_path = ?')
      values.push(payload.file_path ?? null)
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
     SET status = 'rejected', error_message = 'App was deleted', updated_at = ?
     WHERE app_id = ? AND status IN ('triggered', 'in_progress')`,
    )
    .run(now, appId)
  return result.changes
}

export function cancelJob(jobId: string, appId: number): BackupJob {
  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if (job.app_id !== appId) {
    throw new AppError('Forbidden', 403)
  }
  if (job.status !== 'triggered' && job.status !== 'in_progress') {
    throw new AppError('Only active jobs can be cancelled', 400)
  }

  const targetStatus = job.status === 'triggered' ? 'rejected' : 'failed'
  return updateStatus(jobId, targetStatus, {
    error_message: 'Cancelled by user',
    completed_at: new Date().toISOString(),
  })
}

export function markInProgress(jobId: string, appId: number, targetId: number): BackupJob {
  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Referenced backup job not found', 404)
  }
  if (job.app_id !== appId) {
    throw new AppError('Forbidden', 403)
  }
  if (job.storage_target_id !== targetId) {
    throw new AppError('Job does not reference this storage target', 400)
  }
  if (job.status === 'triggered') {
    return updateStatus(jobId, 'in_progress', {
      started_at: new Date().toISOString(),
    })
  }
  return job
}

interface ReportResultData {
  status: 'success' | 'failed'
  bytes_uploaded?: number | null
  duration_seconds?: number | null
  error_message?: string | null
  file_name?: string | null
  file_path?: string | null
}

export function reportResult(jobId: string, appId: number, data: ReportResultData): BackupJob {
  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if (job.app_id !== appId) {
    throw new AppError('Backup job not found', 404)
  }
  return updateStatus(jobId, data.status, {
    completed_at: new Date().toISOString(),
    bytes_uploaded: data.bytes_uploaded ?? null,
    duration_seconds: data.duration_seconds ?? null,
    error_message: data.error_message ?? null,
    file_name: data.file_name ?? null,
    file_path: data.file_path ?? null,
  })
}

interface SelfReportData {
  storage_target_id: number
  status: 'success' | 'failed'
  bytes_uploaded?: number | null
  duration_seconds?: number | null
  error_message?: string | null
  file_name?: string | null
  file_path?: string | null
}

export function selfReport(appId: number, data: SelfReportData): BackupJob {
  const target = db
    .prepare('SELECT id, status, deleted_at FROM storage_targets WHERE id = ?')
    .get(data.storage_target_id) as
    | { id: number; status: string; deleted_at: string | null }
    | undefined
  if (!target || target.deleted_at !== null || target.status !== 'active') {
    throw new AppError('Storage target not found or is inactive', 400)
  }

  const now = new Date().toISOString()
  return createJob({
    app_id: appId,
    storage_target_id: data.storage_target_id,
    triggered_by: 'self',
    status: data.status,
    bytes_uploaded: data.bytes_uploaded ?? null,
    duration_seconds: data.duration_seconds ?? null,
    error_message: data.error_message ?? null,
    file_name: data.file_name ?? null,
    file_path: data.file_path ?? null,
    triggered_at: now,
    started_at: now,
    completed_at: now,
  })
}
