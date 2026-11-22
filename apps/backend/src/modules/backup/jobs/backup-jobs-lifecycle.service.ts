import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { assertStorageTargetTypeEnabled } from '../storage-targets/storage-targets.domain.js'
import {
  buildJobFilePrefix,
  computeLeaseExpiresAt,
  isIdempotentResultMatch,
  isTerminalStatus,
} from './backup-jobs.domain.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import { createJob, getJobById, sweepExpiredJobs, updateStatus } from './backup-jobs.store.js'
import { refreshActiveJobLease } from './backup-jobs-lease.store.js'
import { verifyArtifactOnTarget } from './backup-verification.service.js'

export interface ReportResultData {
  status: 'success' | 'failed'
  bytes_uploaded?: number | null
  duration_seconds?: number | null
  error_message?: string | null
  file_name?: string | null
  file_path?: string | null
  sha256?: string | null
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
  sweepExpiredJobs(appId)
  const fresh = getJobById(jobId)!
  if (isTerminalStatus(fresh.status)) {
    throw new AppError(
      `Cannot mark job in progress: job is already in terminal state '${fresh.status}'`,
      400,
    )
  }
  if (fresh.status === 'triggered') {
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
  return fresh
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
  if (isTerminalStatus(fresh.status)) {
    if (isIdempotentResultMatch(fresh, data)) {
      return fresh
    }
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
  const baseMetadata = {
    completed_at: new Date().toISOString(),
    bytes_uploaded: data.bytes_uploaded ?? null,
    duration_seconds: data.duration_seconds ?? null,
    file_name: data.file_name ?? null,
    file_path: canonicalFilePath,
    sha256: normalizedSha256,
  }

  if (data.status === 'failed') {
    return updateStatus(jobId, 'failed', {
      ...baseMetadata,
      error_message: data.error_message ?? null,
    })
  }

  let verification
  try {
    verification = await verifyArtifactOnTarget({
      jobId,
      storageTargetId: fresh.storage_target_id,
      filePath: canonicalFilePath,
      expectedBytes: data.bytes_uploaded ?? null,
      expectedSha256: normalizedSha256,
      verifiedBy: 'system',
    })
  } catch (error: unknown) {
    if (error instanceof AppError && error.statusCode === 503) {
      refreshActiveJobLease(fresh)
    }
    throw error
  }

  if (verification.status === 'failed') {
    return updateStatus(jobId, 'failed', {
      ...baseMetadata,
      error_message: verification.error_message ?? 'Backup verification failed',
    })
  }

  return updateStatus(jobId, 'success', {
    ...baseMetadata,
    error_message: null,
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

  assertStorageTargetTypeEnabled(target.type)

  const nowIso = new Date().toISOString()
  const leaseExpiresAt = computeLeaseExpiresAt(nowIso)

  try {
    const job = db.transaction(() =>
      createJob({
        project_id: projectId,
        storage_target_id: targetId,
        triggered_by: 'self',
        status: 'in_progress',
        triggered_at: nowIso,
        started_at: nowIso,
        lease_expires_at: leaseExpiresAt,
      }),
    )()
    return {
      job_id: job.id,
      storage_target_id: targetId,
      path_prefix: buildJobFilePrefix(projectId, job.id),
    }
  } catch (err) {
    if (err instanceof Error && (err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new AppError('A backup is already in progress for this Project', 409)
    }
    throw err
  }
}
