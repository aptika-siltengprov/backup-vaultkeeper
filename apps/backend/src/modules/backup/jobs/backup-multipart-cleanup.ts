import { logger } from '../../../utils/logger.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { sweepExpiredJobsReturning } from './backup-jobs.store.js'
import { abortS3MultipartUpload } from './backup-multipart-s3.adapter.js'
import {
  getOpenMultipartUploadForJob,
  markMultipartUploadAborted,
} from './backup-multipart-upload.store.js'

export async function abortOpenMultipartUploadForJob(
  jobId: string,
  storageTargetId: number,
): Promise<void> {
  const openUpload = getOpenMultipartUploadForJob(jobId)
  if (!openUpload) return

  const now = new Date().toISOString()
  try {
    const target = getStorageTargetWithSecrets(storageTargetId, { includeDeleted: true })
    if (target.type === 's3') {
      await abortS3MultipartUpload(target, openUpload.object_key, openUpload.s3_upload_id)
    }
  } catch (error: unknown) {
    logger.warn(
      'Best-effort S3 AbortMultipartUpload failed for job %s upload %s: %s',
      jobId,
      openUpload.id,
      error instanceof Error ? error.message : String(error),
    )
  } finally {
    markMultipartUploadAborted(openUpload.id, now)
  }
}

/** Sweeps expired jobs and awaits best-effort S3 multipart abort cleanup for each. */
export async function sweepExpiredJobsAndCleanup(projectOrAppId?: number): Promise<number> {
  const expired = sweepExpiredJobsReturning(projectOrAppId)
  await Promise.allSettled(
    expired.map((row) => abortOpenMultipartUploadForJob(row.id, row.storage_target_id)),
  )
  return expired.length
}

/** Sweeps expired jobs and schedules best-effort S3 multipart abort cleanup in the background. */
export function sweepExpiredJobsWithBestEffortCleanup(projectOrAppId?: number): number {
  const expired = sweepExpiredJobsReturning(projectOrAppId)
  for (const row of expired) {
    void abortOpenMultipartUploadForJob(row.id, row.storage_target_id)
  }
  return expired.length
}
