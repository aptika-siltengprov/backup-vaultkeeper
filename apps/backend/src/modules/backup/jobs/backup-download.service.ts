import type { Readable } from 'node:stream'
import { getJobById } from './backup-jobs.store.js'
import { buildJobFilePrefix } from './backup-jobs.domain.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { assertStorageTargetTypeEnabled } from '../storage-targets/storage-targets.domain.js'
import { getStorageDriver } from '../storage-drivers/index.js'
import { AppError } from '../../../utils/app-error.js'
import { validateRelativePath } from '../../../utils/path-validator.js'

export interface DownloadResult {
  stream: Readable
  fileName: string
  contentType: string
  contentLength?: number
}

export async function getBackupFileStream(jobId: string): Promise<DownloadResult> {
  const job = getJobById(jobId)
  if (!job) throw new AppError('Backup job not found', 404)
  if (!job.file_path) throw new AppError('No backup file recorded for this job', 404)

  validateRelativePath(job.file_path)

  const projectId = job.project_id ?? job.app_id
  const expectedPrefix = buildJobFilePrefix(projectId, job.id)
  if (!job.file_path.startsWith(expectedPrefix)) {
    throw new AppError('Backup file path is outside project job scope', 403)
  }

  const target = getStorageTargetWithSecrets(job.storage_target_id, { includeDeleted: true })
  assertStorageTargetTypeEnabled(target.type)
  const fileName = job.file_name || `backup-${jobId}`

  const driver = getStorageDriver(target)
  const streamResult = await driver.openStream(job.file_path)

  return {
    stream: streamResult.stream,
    fileName,
    contentType: streamResult.contentType || 'application/octet-stream',
    contentLength: streamResult.contentLength,
  }
}
