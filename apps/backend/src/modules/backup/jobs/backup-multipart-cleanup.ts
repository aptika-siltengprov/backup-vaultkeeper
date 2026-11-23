import { logger } from '../../../utils/logger.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { sweepExpiredJobsWithIds } from './backup-jobs.store.js'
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
    const target = getStorageTargetWithSecrets(storageTargetId)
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

export function sweepAndAbortExpiredMultipartUploads(projectOrAppId?: number): number {
  const expired = sweepExpiredJobsWithIds(projectOrAppId)
  for (const row of expired) {
    void abortOpenMultipartUploadForJob(row.id, row.storage_target_id)
  }
  return expired.length
}
