import { emitBackupJobFailedAlert } from '../alerts/backup-alert-emitters.js'
import { logger } from '../../../utils/logger.js'
import { S3StorageDriver } from '../storage-drivers/s3-driver.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import type { SweptExpiredJob } from './backup-jobs.store.js'
import {
  getOpenMultipartUploadForJob,
  listOrphanedOpenMultipartUploads,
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
      await new S3StorageDriver(target).abortMultipartUpload(
        openUpload.object_key,
        openUpload.s3_upload_id,
      )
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

/** Emits failure alerts and awaits S3 multipart abort cleanup for expired (and optionally orphaned) jobs. */
export async function awaitSweptJobCleanup(
  expired: SweptExpiredJob[],
  sweepOrphans: boolean,
): Promise<void> {
  for (const row of expired) {
    emitBackupJobFailedAlert(row)
  }
  const cleanupTasks = expired.map((row) =>
    abortOpenMultipartUploadForJob(row.id, row.storage_target_id),
  )

  if (sweepOrphans) {
    const expiredIds = new Set(expired.map((row) => row.id))
    for (const orphan of listOrphanedOpenMultipartUploads()) {
      if (!expiredIds.has(orphan.backup_job_id)) {
        cleanupTasks.push(
          abortOpenMultipartUploadForJob(orphan.backup_job_id, orphan.storage_target_id),
        )
      }
    }
  }

  await Promise.allSettled(cleanupTasks)
}

/** Emits failure alerts and schedules best-effort S3 multipart abort cleanup in the background. */
export function dispatchSweptJobCleanup(expired: SweptExpiredJob[]): void {
  for (const row of expired) {
    emitBackupJobFailedAlert(row)
    void abortOpenMultipartUploadForJob(row.id, row.storage_target_id)
  }
}
