import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { emitBackupJobFailedAlert } from '../alerts/backup-alert-emitters.js'
import { clearOverdueAlertState } from '../alerts/backup-overdue-alerts.service.js'
import { assertStorageTargetTypeEnabled } from '../storage-targets/storage-targets.domain.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import {
  buildJobFilePrefix,
  computeLeaseExpiresAt,
  isIdempotentResultMatch,
  isTerminalStatus,
  validateStateTransition,
} from './backup-jobs.domain.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import {
  createJob,
  findActiveJobForProject,
  getJobById,
  getJobByIdempotencyKey,
  rejectInFlightJobRowsForProject,
  sweepExpiredJobsReturning,
  updateStatus,
} from './backup-jobs.store.js'
import {
  abortOpenMultipartUploadForJob,
  awaitSweptJobCleanup,
  dispatchSweptJobCleanup,
} from './backup-multipart-cleanup.js'
import type { StorageTargetWithSecrets } from './backup-multipart-s3.adapter.js'
import { getCompletedMultipartUploadForJob } from './backup-multipart-upload.store.js'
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

/** Sweeps expired jobs synchronously and dispatches best-effort alerts and S3 multipart aborts. */
export function sweepExpiredJobs(projectOrAppId?: number): number {
  const expired = sweepExpiredJobsReturning(projectOrAppId)
  if (expired.length > 0) {
    dispatchSweptJobCleanup(expired)
  }
  return expired.length
}

/** Sweeps expired jobs and awaits alerts and S3 multipart abort cleanup (plus orphan sweep when unscoped). */
export async function sweepExpiredJobsAndCleanup(projectOrAppId?: number): Promise<number> {
  const expired = sweepExpiredJobsReturning(projectOrAppId)
  await awaitSweptJobCleanup(expired, projectOrAppId === undefined)
  return expired.length
}

/** Sweeps expired jobs for the Project and returns any remaining active Backup Job. */
export function getActiveJobForProject(
  projectOrAppId: number,
): (BackupJob & { project_id?: number | null; project_name?: string | null }) | null {
  sweepExpiredJobs(projectOrAppId)
  return findActiveJobForProject(projectOrAppId)
}

export function hasActiveJob(projectOrAppId: number): boolean {
  return getActiveJobForProject(projectOrAppId) !== null
}

/**
 * Rejects in-flight Backup Jobs for an archiving Project inside the caller's transaction
 * and returns a post-commit callback that aborts any open S3 Multipart Uploads.
 */
export function rejectInFlightJobsForProject(projectId: number): () => Promise<void> {
  const rejected = rejectInFlightJobRowsForProject(projectId)
  return async () => {
    if (rejected.length === 0) return
    await Promise.allSettled(
      rejected.map((row) => abortOpenMultipartUploadForJob(row.id, row.storage_target_id)),
    )
  }
}

export interface LoadActiveJobOptions {
  ownershipErrorStatus?: 403 | 404
  actionLabel?: string
  requiredTargetType?: 's3' | 'local'
  nonMatchingTargetMessage?: string
}

/**
 * Sweeps expired jobs for the Project, loads the Backup Job, verifies ownership and active state,
 * and optionally validates the associated active Storage Target.
 */
export function loadActiveJobForProject(
  jobId: string,
  projectId: number,
  options: LoadActiveJobOptions & { requiredTargetType: 's3' | 'local' },
): { job: BackupJob; target: StorageTargetWithSecrets }
export function loadActiveJobForProject(
  jobId: string,
  projectId: number,
  options?: LoadActiveJobOptions,
): { job: BackupJob; target?: StorageTargetWithSecrets }
export function loadActiveJobForProject(
  jobId: string,
  projectId: number,
  options: LoadActiveJobOptions = {},
): { job: BackupJob; target?: StorageTargetWithSecrets } {
  const ownershipErrorStatus = options.ownershipErrorStatus ?? 403
  const actionLabel = options.actionLabel ?? 'access'

  sweepExpiredJobs(projectId)

  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if ((job.project_id ?? job.app_id) !== projectId) {
    throw new AppError(
      ownershipErrorStatus === 404
        ? 'Backup job not found'
        : 'Backup job does not belong to this project',
      ownershipErrorStatus,
    )
  }
  if (job.status !== 'triggered' && job.status !== 'in_progress') {
    throw new AppError(`Cannot ${actionLabel} for job in '${job.status}' state`, 409)
  }

  if (!options.requiredTargetType) {
    return { job }
  }

  const target = getStorageTargetWithSecrets(job.storage_target_id)
  if (target.status !== 'active') {
    throw new AppError('Storage target is not active', 403)
  }
  if (
    target.type !== options.requiredTargetType ||
    (options.requiredTargetType === 'local' && !target.local_path)
  ) {
    throw new AppError(
      options.nonMatchingTargetMessage ??
        `Endpoint is only supported for ${options.requiredTargetType} storage targets`,
      400,
    )
  }

  return { job, target }
}

/** Verifies the Backup Job has an active lease and returns remaining lease seconds. */
export function assertActiveLease(job: BackupJob): number {
  if (!job.lease_expires_at) {
    throw new AppError('Backup job has no active lease', 409)
  }
  const remainingLeaseSeconds = Math.floor((Date.parse(job.lease_expires_at) - Date.now()) / 1000)
  if (remainingLeaseSeconds <= 0) {
    throw new AppError('Backup job lease has expired', 409)
  }
  return remainingLeaseSeconds
}

/** Transitions a triggered job to in_progress with an initial lease, or extends an active lease. */
export function refreshActiveJobLease(job: BackupJob): BackupJob {
  if (job.status === 'triggered') {
    const startedAt = new Date().toISOString()
    const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
    return db.transaction(() => {
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(
        leaseExpiresAt,
        job.id,
      )
      return updateStatus(job.id, 'in_progress', {
        started_at: startedAt,
      })
    })()
  }

  const nowIso = new Date().toISOString()
  const startedAt = job.started_at ?? job.triggered_at
  const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
  db.prepare('UPDATE backup_jobs SET lease_expires_at = ?, updated_at = ? WHERE id = ?').run(
    leaseExpiresAt,
    nowIso,
    job.id,
  )
  return getJobById(job.id)!
}

export function renewJobLease(jobId: string, projectId: number): BackupJob {
  const { job } = loadActiveJobForProject(jobId, projectId, {
    ownershipErrorStatus: 404,
    actionLabel: 'renew lease',
  })
  return refreshActiveJobLease(job)
}

export async function cancelJob(jobId: string, appId: number): Promise<BackupJob> {
  const updated = db.transaction(() => {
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
      failure_reason: 'cancelled',
      completed_at: new Date().toISOString(),
    })
  })()

  await abortOpenMultipartUploadForJob(jobId, updated.storage_target_id)
  return updated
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
    return refreshActiveJobLease(fresh)
  }
  return fresh
}

function commitResultTransition(
  jobId: string,
  targetStatus: 'success' | 'failed',
  fields: Parameters<typeof updateStatus>[2],
  data: ReportResultData,
): BackupJob {
  return db.transaction(() => {
    const current = getJobById(jobId)
    if (!current) {
      throw new AppError('Backup job not found', 404)
    }
    if (isTerminalStatus(current.status)) {
      if (isIdempotentResultMatch(current, data)) {
        return current
      }
      throw new AppError(
        `Cannot report result for backup job in terminal state '${current.status}'`,
        409,
      )
    }
    return updateStatus(jobId, targetStatus, fields)
  })()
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
  await sweepExpiredJobsAndCleanup(appId)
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
    const updated = commitResultTransition(
      jobId,
      'failed',
      {
        ...baseMetadata,
        error_message: data.error_message ?? null,
        failure_reason: 'client_reported',
      },
      data,
    )
    await abortOpenMultipartUploadForJob(jobId, fresh.storage_target_id)
    emitBackupJobFailedAlert(updated)
    return updated
  }

  if (fresh.status === 'triggered') {
    validateStateTransition(fresh.status, 'success')
  }

  const completedMultipart = data.file_name
    ? getCompletedMultipartUploadForJob(jobId, { fileName: data.file_name })
    : undefined

  if (!normalizedSha256 && !completedMultipart) {
    throw new AppError('sha256 is required when status is success', 400)
  }

  let verification
  try {
    verification = await verifyArtifactOnTarget({
      jobId,
      storageTargetId: fresh.storage_target_id,
      filePath: canonicalFilePath,
      expectedBytes: data.bytes_uploaded ?? null,
      expectedSha256: normalizedSha256,
      expectedEtag: completedMultipart?.etag ?? null,
      verifiedBy: 'system',
    })
  } catch (error: unknown) {
    if (error instanceof AppError && error.statusCode === 503) {
      refreshActiveJobLease(fresh)
    }
    throw error
  }

  if (verification.status === 'failed') {
    const updated = commitResultTransition(
      jobId,
      'failed',
      {
        ...baseMetadata,
        error_message: verification.error_message ?? 'Backup verification failed',
        failure_reason: 'verification_failed',
      },
      data,
    )
    await abortOpenMultipartUploadForJob(jobId, fresh.storage_target_id)
    emitBackupJobFailedAlert(updated)
    return updated
  }

  const updated = commitResultTransition(
    jobId,
    'success',
    {
      ...baseMetadata,
      error_message: null,
      failure_reason: null,
    },
    data,
  )
  clearOverdueAlertState(projectId)
  return updated
}

export interface StartBackupResult {
  job_id: string
  storage_target_id: number
  path_prefix: string
}

export interface ActiveBackupJobResponse {
  job_id: string
  status: 'triggered' | 'in_progress'
  storage_target_id: number
  path_prefix: string
  triggered_by: 'manual' | 'self' | 'scheduled'
  triggered_at: string
  started_at: string | null
  lease_expires_at: string | null
}

function resolveExistingIdempotentStart(
  projectId: number,
  targetId: number,
  idempotencyKey: string,
): StartBackupResult | null {
  const existing = getJobByIdempotencyKey(projectId, idempotencyKey)
  if (!existing) {
    return null
  }
  if (isTerminalStatus(existing.status) || existing.status !== 'in_progress') {
    throw new AppError(
      'Idempotency-Key already used by a completed or non-active backup job',
      409,
      true,
      undefined,
      { job_id: existing.id },
    )
  }
  if (existing.storage_target_id !== targetId) {
    throw new AppError(
      'Idempotency-Key was already used with a different storage_target_id',
      409,
      true,
      undefined,
      { job_id: existing.id },
    )
  }
  return {
    job_id: existing.id,
    storage_target_id: existing.storage_target_id,
    path_prefix: buildJobFilePrefix(projectId, existing.id),
  }
}

export function getActiveBackupJob(projectId: number): ActiveBackupJobResponse | null {
  const job = getActiveJobForProject(projectId)
  if (!job) {
    return null
  }
  return {
    job_id: job.id,
    status: job.status as 'triggered' | 'in_progress',
    storage_target_id: job.storage_target_id,
    path_prefix: buildJobFilePrefix(projectId, job.id),
    triggered_by: job.triggered_by,
    triggered_at: job.triggered_at,
    started_at: job.started_at ?? null,
    lease_expires_at: job.lease_expires_at ?? null,
  }
}

export function startSelfBackup(
  projectId: number,
  storageTargetId?: number,
  idempotencyKey?: string,
): StartBackupResult {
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

  if (idempotencyKey) {
    sweepExpiredJobs(projectId)
    const replay = resolveExistingIdempotentStart(projectId, targetId, idempotencyKey)
    if (replay) {
      return replay
    }
  }

  const nowIso = new Date().toISOString()
  const leaseExpiresAt = computeLeaseExpiresAt(nowIso)

  try {
    sweepExpiredJobs(projectId)
    const job = db.transaction(() =>
      createJob({
        project_id: projectId,
        storage_target_id: targetId,
        triggered_by: 'self',
        status: 'in_progress',
        triggered_at: nowIso,
        started_at: nowIso,
        lease_expires_at: leaseExpiresAt,
        idempotency_key: idempotencyKey ?? null,
      }),
    )()
    return {
      job_id: job.id,
      storage_target_id: targetId,
      path_prefix: buildJobFilePrefix(projectId, job.id),
    }
  } catch (err) {
    if (err instanceof Error && (err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      if (idempotencyKey) {
        const replay = resolveExistingIdempotentStart(projectId, targetId, idempotencyKey)
        if (replay) {
          return replay
        }
      }
      const activeJob = getActiveJobForProject(projectId)
      throw new AppError(
        'A backup is already in progress for this Project',
        409,
        true,
        undefined,
        activeJob ? { job_id: activeJob.id } : undefined,
      )
    }
    throw err
  }
}
