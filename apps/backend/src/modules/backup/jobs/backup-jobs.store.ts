import crypto from 'node:crypto'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { verifyArtifactOnTarget } from './backup-verification.service.js'
import {
  createBackupJobSchema,
  updateBackupJobStatusSchema,
  type BackupJob,
} from './backup-jobs.schemas.js'
import { allowedTransitions, computeLeaseExpiresAt } from './backup-jobs.domain.js'
import { parseOrThrow } from '../../../utils/validation.js'

const TRIGGERED_TIMEOUT_MS = 30_000

export function getJobById(
  id: string,
): (BackupJob & { project_id?: number | null; project_name?: string | null }) | null {
  const row = db
    .prepare(
      `
      SELECT bj.id, bj.app_id, bj.project_id, p.name as project_name,
             bj.storage_target_id, bj.triggered_by, bj.status, bj.triggered_at,
             bj.started_at, bj.completed_at, bj.bytes_uploaded, bj.duration_seconds, bj.error_message,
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
             bj.started_at, bj.completed_at, bj.bytes_uploaded, bj.duration_seconds, bj.error_message,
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

export function sweepExpiredJobs(projectOrAppId?: number): number {
  const now = new Date().toISOString()
  const triggeredCutoff = new Date(Date.now() - TRIGGERED_TIMEOUT_MS).toISOString()
  const scopeClause = projectOrAppId !== undefined ? '(project_id = ? OR app_id = ?) AND ' : ''
  const scopeParams = projectOrAppId !== undefined ? [projectOrAppId, projectOrAppId] : []

  const r1 = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'failed', error_message = 'Job timed out', completed_at = ?, updated_at = ?
       WHERE ${scopeClause}status = 'triggered' AND triggered_at < ?`,
    )
    .run(now, now, ...scopeParams, triggeredCutoff)
  const r2 = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'failed', error_message = 'Job lease expired', completed_at = ?, updated_at = ?
       WHERE ${scopeClause}status = 'in_progress' AND lease_expires_at IS NOT NULL AND lease_expires_at < ?`,
    )
    .run(now, now, ...scopeParams, now)
  return r1.changes + r2.changes
}

export function expireStaleTriggeredJobs(projectOrAppId: number): number {
  return sweepExpiredJobs(projectOrAppId)
}

export function hasActiveJob(projectOrAppId: number): boolean {
  sweepExpiredJobs(projectOrAppId)

  const row = db
    .prepare(
      `
      SELECT id FROM backup_jobs
      WHERE (project_id = ? OR app_id = ?) AND status IN ('triggered', 'in_progress')
      LIMIT 1
    `,
    )
    .get(projectOrAppId, projectOrAppId)

  return !!row
}

export function rejectInFlightJobsForProject(projectId: number): number {
  const now = new Date().toISOString()
  const result = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'rejected', error_message = 'Project archived', completed_at = ?, updated_at = ?
       WHERE project_id = ? AND status IN ('triggered', 'in_progress')`,
    )
    .run(now, now, projectId)
  return result.changes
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
    if (hasActiveJob(activeCheckId)) {
      throw new AppError('A backup is already in progress for this Project', 409)
    }
  }

  const jobId = data.id ?? `bk_${crypto.randomBytes(16).toString('hex')}`

  db.prepare(
    `
    INSERT INTO backup_jobs (
      id, app_id, project_id, storage_target_id, triggered_by, status,
      triggered_at, started_at, completed_at, bytes_uploaded,
      duration_seconds, error_message, file_name, file_path,
      callback_url, lease_expires_at, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?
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
    data.file_name ?? null,
    data.file_path ?? null,
    data.callback_url ?? null,
    data.lease_expires_at ?? null,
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
  if ((job.project_id ?? job.app_id) !== appId) {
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
  if ((job.project_id ?? job.app_id) !== appId) {
    throw new AppError('Forbidden', 403)
  }
  if (job.storage_target_id !== targetId) {
    throw new AppError('Job does not reference this storage target', 400)
  }
  if (['rejected', 'failed', 'success'].includes(job.status)) {
    throw new AppError(
      `Cannot mark job in progress: job is already in terminal state '${job.status}'`,
      400,
    )
  }
  if (job.status === 'triggered') {
    const startedAt = new Date().toISOString()
    const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
    return db.transaction(() => {
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(
        leaseExpiresAt,
        jobId,
      )
      return updateStatus(jobId, 'in_progress', {
        started_at: startedAt,
      })
    })()
  }
  return job
}

export function renewJobLease(jobId: string, projectId: number): BackupJob {
  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if ((job.project_id ?? job.app_id) !== projectId) {
    throw new AppError('Backup job not found', 404)
  }

  sweepExpiredJobs(projectId)
  const fresh = getJobById(jobId)!
  if (fresh.status !== 'in_progress') {
    throw new AppError(`Cannot renew lease for job in status '${fresh.status}'`, 409)
  }

  const nowIso = new Date().toISOString()
  const startedAt = fresh.started_at ?? fresh.triggered_at
  const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
  db.prepare('UPDATE backup_jobs SET lease_expires_at = ?, updated_at = ? WHERE id = ?').run(
    leaseExpiresAt,
    nowIso,
    jobId,
  )
  return getJobById(jobId)!
}

export interface ReportResultData {
  status: 'success' | 'failed'
  bytes_uploaded?: number | null
  duration_seconds?: number | null
  error_message?: string | null
  file_name?: string | null
  file_path?: string | null
  sha256?: string | null
}

export function buildJobFilePrefix(projectId: number, jobId: string): string {
  return `${projectId}/${jobId}/`
}

export async function reportResult(
  jobId: string,
  appId: number,
  data: ReportResultData,
): Promise<BackupJob> {
  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if ((job.project_id ?? job.app_id) !== appId) {
    throw new AppError('Backup job not found', 404)
  }
  sweepExpiredJobs(appId)
  const fresh = getJobById(jobId)!
  if (['failed', 'rejected', 'success'].includes(fresh.status)) {
    throw new AppError(
      `Cannot report result for backup job in terminal state '${fresh.status}'`,
      409,
    )
  }
  const projectId = fresh.project_id ?? fresh.app_id
  const canonicalFilePath = data.file_name
    ? `${buildJobFilePrefix(projectId, jobId)}${data.file_name}`
    : null
  const normalizedSha256 = data.sha256 ? data.sha256.toLowerCase() : null

  if (data.status === 'failed') {
    return updateStatus(jobId, 'failed', {
      completed_at: new Date().toISOString(),
      bytes_uploaded: data.bytes_uploaded ?? null,
      duration_seconds: data.duration_seconds ?? null,
      error_message: data.error_message ?? null,
      file_name: data.file_name ?? null,
      file_path: canonicalFilePath,
      sha256: normalizedSha256,
    })
  }

  const verification = await verifyArtifactOnTarget({
    jobId,
    storageTargetId: fresh.storage_target_id,
    filePath: canonicalFilePath,
    expectedBytes: data.bytes_uploaded ?? null,
    expectedSha256: normalizedSha256,
    verifiedBy: 'system',
  })

  if (verification.status === 'failed') {
    return updateStatus(jobId, 'failed', {
      completed_at: new Date().toISOString(),
      bytes_uploaded: data.bytes_uploaded ?? null,
      duration_seconds: data.duration_seconds ?? null,
      error_message: verification.error_message ?? 'Backup verification failed',
      file_name: data.file_name ?? null,
      file_path: canonicalFilePath,
      sha256: normalizedSha256,
    })
  }

  return updateStatus(jobId, 'success', {
    completed_at: new Date().toISOString(),
    bytes_uploaded: data.bytes_uploaded ?? null,
    duration_seconds: data.duration_seconds ?? null,
    error_message: null,
    file_name: data.file_name ?? null,
    file_path: canonicalFilePath,
    sha256: normalizedSha256,
  })
}

export interface StartBackupResult {
  job_id: string
  storage_target_id: number
  path_prefix: string
}

export function startSelfBackup(projectId: number, storageTargetId?: number): StartBackupResult {
  const project = db
    .prepare('SELECT id, archived_at, default_storage_target_id FROM projects WHERE id = ?')
    .get(projectId) as
    { id: number; archived_at: string | null; default_storage_target_id: number | null } | undefined

  if (!project) {
    throw new AppError('Project not found', 404)
  }

  if (project.archived_at !== null) {
    throw new AppError('Project is archived', 400)
  }

  const targetId = storageTargetId ?? project.default_storage_target_id
  if (!targetId) {
    throw new AppError('No storage target specified and no default storage target configured', 400)
  }

  const target = db
    .prepare('SELECT id, type, status FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(targetId) as { id: number; type: string; status: string } | undefined

  if (!target) {
    throw new AppError('Storage target not found', 400)
  }

  if (target.status !== 'active') {
    throw new AppError('Storage target is inactive', 400)
  }

  if (target.type === 'sftp') {
    throw new AppError('SFTP storage target is disabled', 400)
  }

  const now = new Date()
  const nowIso = now.toISOString()
  const leaseExpiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString()

  try {
    const job = createJob({
      project_id: projectId,
      storage_target_id: targetId,
      triggered_by: 'self',
      status: 'in_progress',
      triggered_at: nowIso,
      started_at: nowIso,
      lease_expires_at: leaseExpiresAt,
    })
    return {
      job_id: job.id,
      storage_target_id: targetId,
      path_prefix: `${projectId}/${job.id}/`,
    }
  } catch (err) {
    if (err instanceof Error && (err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new AppError('A backup is already in progress for this Project', 409)
    }
    throw err
  }
}
