import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { AppError } from '../../../utils/app-error.js'
import { getJobById } from './backup-jobs.store.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { getStorageDriver } from '../storage-drivers/index.js'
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

export async function scheduleVerification(projectId: number): Promise<BackupFileVerification[]> {
  const jobs = db
    .prepare(
      `
      SELECT bj.id, bj.triggered_at
      FROM backup_jobs bj
      INNER JOIN projects p ON bj.project_id = p.id
      WHERE bj.project_id = ? AND bj.status = 'success' AND p.archived_at IS NULL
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
    const result = await verifyBackupFile(job.id, 'system')
    results.push(result)
    if (result.status === 'success') break
  }

  if (results.length > 0 && results.every((r) => r.status === 'failed')) {
    logger.warn('All scheduled verification attempts failed for project %d', projectId)
  }

  return results
}
