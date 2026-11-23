import { AppError } from '../../../utils/app-error.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import { getJobById } from './backup-jobs.store.js'
import { sweepExpiredJobsWithBestEffortCleanup } from './backup-multipart-cleanup.js'
import type { StorageTargetWithSecrets } from './backup-multipart-s3.adapter.js'

/** Loads a Backup Job, verifies project ownership, non-terminal state, and active S3 target. */
export function loadAndValidateS3Job(
  jobId: string,
  projectId: number,
  actionLabel: string,
  nonS3Message: string,
): { job: BackupJob; target: StorageTargetWithSecrets } {
  sweepExpiredJobsWithBestEffortCleanup(projectId)

  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if (job.project_id !== projectId) {
    throw new AppError('Backup job does not belong to this project', 403)
  }
  if (job.status !== 'triggered' && job.status !== 'in_progress') {
    throw new AppError(`Cannot ${actionLabel} for job in '${job.status}' state`, 409)
  }

  const target = getStorageTargetWithSecrets(job.storage_target_id)
  if (target.status !== 'active') {
    throw new AppError('Storage target is not active', 403)
  }
  if (target.type !== 's3') {
    throw new AppError(nonS3Message, 400)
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

/** Joins an optional Storage Target s3_path prefix with a job-relative file path. */
export function buildS3ObjectKey(
  s3Path: string | null | undefined,
  relativeFilePath: string,
): string {
  const basePath = (s3Path ?? '').replace(/^\/+|\/+$/g, '')
  return basePath ? `${basePath}/${relativeFilePath}` : relativeFilePath
}
