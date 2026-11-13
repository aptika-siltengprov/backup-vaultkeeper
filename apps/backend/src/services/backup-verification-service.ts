import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { AppError } from '../utils/app-error.js'
import { getJobById } from './backup-jobs-service.js'
import { getStorageTargetWithSecrets } from './storage-targets-service.js'
import { getStorageDriver } from './storage-drivers/index.js'
import type { BackupFileVerification } from '../types/backup-file-verifications-schemas.js'
import { validateRelativePath } from '../utils/path-validator.js'

/**
 * Gets all verification records for a specific backup job, sorted by verified_at DESC.
 */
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

/**
 * Performs verification on the storage target for the given backup job.
 * If the check fails (connection, file not found, size mismatch), a 'failed' record is saved and returned.
 * If validation inputs are incorrect (e.g. invalid job status), an AppError is thrown.
 */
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

  const target = getStorageTargetWithSecrets(job.storage_target_id)
  const now = new Date().toISOString()

  let status: 'success' | 'failed' = 'success'
  let errorMessage: string | null = null
  let fileSizeOnTarget: number | null = null

  try {
    const driver = getStorageDriver(target)
    const fileStats = await driver.stat(job.file_path)
    fileSizeOnTarget = fileStats.size

    // Perform size validation if bytes_uploaded is present in job metadata
    if (job.bytes_uploaded !== null && fileSizeOnTarget !== null) {
      if (fileSizeOnTarget !== job.bytes_uploaded) {
        status = 'failed'
        errorMessage = `Size mismatch: expected ${job.bytes_uploaded} bytes, found ${fileSizeOnTarget} bytes`
      }
    }
  } catch (error: unknown) {
    status = 'failed'
    errorMessage = error instanceof Error ? error.message : String(error)
  }

  // Insert verification result into the database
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

const SCHEDULED_VERIFICATION_LIMIT = 3

/**
 * Verifies the latest successful backup job for an App.
 * If the latest fails, falls back to preceding successful jobs up to N=3.
 * Returns all verification results attempted in order.
 */
export async function scheduleVerification(appId: number): Promise<BackupFileVerification[]> {
  const jobs = db
    .prepare(
      `
      SELECT id, triggered_at
      FROM backup_jobs
      WHERE app_id = ? AND status = 'success'
      ORDER BY triggered_at DESC
      LIMIT ?
    `,
    )
    .all(appId, SCHEDULED_VERIFICATION_LIMIT) as { id: string; triggered_at: string }[]

  if (jobs.length === 0) {
    logger.warn('No successful backup jobs found for app %d', appId)
    return []
  }

  const results: BackupFileVerification[] = []
  for (const job of jobs) {
    const result = await verifyBackupFile(job.id, 'system')
    results.push(result)
    if (result.status === 'success') break
  }

  if (results.length > 0 && results.every((r) => r.status === 'failed')) {
    logger.warn('All scheduled verification attempts failed for app %d', appId)
  }

  return results
}
