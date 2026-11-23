import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { AppError } from '../../../utils/app-error.js'
import { getJobById } from './backup-jobs.store.js'
import { getCompletedMultipartUploadForJob } from './backup-multipart-upload.store.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { isStorageTargetTypeEnabled } from '../storage-targets/storage-targets.domain.js'
import { getStorageDriver } from '../storage-drivers/index.js'
import { StorageArtifactNotFoundError } from '../storage-drivers/types.js'
import type { BackupFileVerification } from './backup-file-verifications.schemas.js'
import { validateRelativePath } from '../../../utils/path-validator.js'

export function getVerificationsForJob(jobId: string): BackupFileVerification[] {
  const job = getJobById(jobId)
  if (!job) throw new AppError('Backup job not found', 404)

  const rows = db
    .prepare(
      `
      SELECT id, backup_job_id, status, verified_at, error_message, file_size_on_target, verified_by
      FROM backup_file_verifications
      WHERE backup_job_id = ?
      ORDER BY verified_at DESC
      `,
    )
    .all(jobId) as BackupFileVerification[]

  return rows
}

export interface VerifyArtifactParams {
  jobId: string
  storageTargetId: number
  filePath: string | null
  expectedBytes: number | null
  expectedSha256?: string | null
  expectedEtag?: string | null
  verifiedBy: 'user' | 'system'
}

export async function verifyArtifactOnTarget(
  params: VerifyArtifactParams,
): Promise<BackupFileVerification> {
  const {
    jobId,
    storageTargetId,
    filePath,
    expectedBytes,
    expectedSha256,
    expectedEtag,
    verifiedBy,
  } = params
  const now = new Date().toISOString()

  let status: 'success' | 'failed' = 'success'
  let errorMessage: string | null = null
  let fileSizeOnTarget: number | null = null

  if (!filePath) {
    status = 'failed'
    errorMessage = 'Backup job has no file path recorded'
  } else {
    try {
      validateRelativePath(filePath)
    } catch (error: unknown) {
      status = 'failed'
      errorMessage = error instanceof Error ? error.message : String(error)
    }

    if (status === 'success') {
      const target = getStorageTargetWithSecrets(storageTargetId, { includeDeleted: true })
      if (!isStorageTargetTypeEnabled(target.type)) {
        throw new AppError(`${target.type.toUpperCase()} storage targets are disabled`, 503)
      }

      const driver = getStorageDriver(target)
      const isMultipartEtagCheck = target.type === 's3' && Boolean(expectedEtag)
      const computeSha256 =
        !isMultipartEtagCheck &&
        (target.type === 'local' || target.type === 's3') &&
        Boolean(expectedSha256)

      try {
        const fileStats = await driver.stat(filePath, { computeSha256 })
        fileSizeOnTarget = fileStats.size

        if (
          expectedBytes !== null &&
          fileSizeOnTarget !== null &&
          fileSizeOnTarget !== expectedBytes
        ) {
          status = 'failed'
          errorMessage = `Size mismatch: expected ${expectedBytes} bytes, found ${fileSizeOnTarget} bytes`
        } else if (isMultipartEtagCheck && expectedEtag) {
          if ((fileStats.etag ?? '') !== expectedEtag) {
            status = 'failed'
            errorMessage = `ETag mismatch: expected ${expectedEtag}, found ${fileStats.etag ?? 'none'}`
          }
        } else if (
          computeSha256 &&
          expectedSha256 &&
          fileStats.sha256 !== expectedSha256.toLowerCase()
        ) {
          status = 'failed'
          errorMessage = `Checksum mismatch: expected ${expectedSha256.toLowerCase()}, found ${fileStats.sha256}`
        }
      } catch (error: unknown) {
        if (
          error instanceof StorageArtifactNotFoundError ||
          (error instanceof AppError && error.statusCode === 403)
        ) {
          status = 'failed'
          errorMessage = error.message
        } else if (error instanceof AppError && error.statusCode === 503) {
          throw error
        } else {
          const message = error instanceof Error ? error.message : String(error)
          throw new AppError(`Storage target unavailable during verification: ${message}`, 503)
        }
      }
    }
  }

  const insertResult = db
    .prepare(
      `
      INSERT INTO backup_file_verifications (
        backup_job_id, status, verified_at, error_message, file_size_on_target, verified_by
      ) VALUES (?, ?, ?, ?, ?, ?)
      `,
    )
    .run(jobId, status, now, errorMessage, fileSizeOnTarget, verifiedBy)

  const createdId = Number(insertResult.lastInsertRowid)

  const created = db
    .prepare(
      `
      SELECT id, backup_job_id, status, verified_at, error_message, file_size_on_target, verified_by
      FROM backup_file_verifications
      WHERE id = ?
      `,
    )
    .get(createdId) as BackupFileVerification

  if (!created) {
    throw new AppError('Failed to retrieve created verification record', 500)
  }

  return created
}

export async function verifyBackupFile(
  jobId: string,
  verifiedBy: 'user' | 'system',
): Promise<BackupFileVerification> {
  const job = getJobById(jobId)
  if (!job) throw new AppError('Backup job not found', 404)

  if (job.status !== 'success') {
    throw new AppError('Only successful backup jobs can be verified', 400)
  }
  if (!job.file_path) {
    throw new AppError('Backup job has no file path recorded', 400)
  }

  validateRelativePath(job.file_path)

  const completedMultipart = getCompletedMultipartUploadForJob(jobId, {
    filePath: job.file_path,
  })

  return verifyArtifactOnTarget({
    jobId,
    storageTargetId: job.storage_target_id,
    filePath: job.file_path,
    expectedBytes: job.bytes_uploaded ?? null,
    expectedSha256: job.sha256 ?? null,
    expectedEtag: completedMultipart?.etag ?? null,
    verifiedBy,
  })
}

const SCHEDULED_VERIFICATION_LIMIT = 3

export async function scheduleVerification(projectId: number): Promise<BackupFileVerification[]> {
  const jobs = db
    .prepare(
      `
      SELECT bj.id, bj.triggered_at
      FROM backup_jobs bj
      INNER JOIN projects p ON bj.project_id = p.id
      INNER JOIN storage_targets st ON bj.storage_target_id = st.id
      WHERE bj.project_id = ? AND bj.status = 'success' AND p.archived_at IS NULL AND st.deleted_at IS NULL
      ORDER BY bj.triggered_at DESC
      LIMIT ?
    `,
    )
    .all(projectId, SCHEDULED_VERIFICATION_LIMIT) as { id: string; triggered_at: string }[]

  if (jobs.length === 0) {
    logger.warn('No successful backup jobs found for project %d', projectId)
    return []
  }

  const results: BackupFileVerification[] = []
  for (const job of jobs) {
    try {
      const result = await verifyBackupFile(job.id, 'system')
      results.push(result)
      if (result.status === 'success') break
    } catch (error: unknown) {
      if (error instanceof AppError && error.statusCode === 503) {
        logger.warn(
          'Scheduled verification aborted for project %d on job %s due to storage unavailability: %s',
          projectId,
          job.id,
          error.message,
        )
        break
      }
      if (error instanceof AppError && error.statusCode === 404) {
        logger.warn(
          'Scheduled verification skipped job %s for project %d because target or job was not found',
          job.id,
          projectId,
        )
        continue
      }
      throw error
    }
  }

  if (results.length > 0 && results.every((r) => r.status === 'failed')) {
    logger.warn('All scheduled verification attempts failed for project %d', projectId)
  }

  return results
}
