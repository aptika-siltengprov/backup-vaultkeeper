import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, realpath, unlink } from 'node:fs/promises'
import { dirname, join, sep } from 'node:path'
import type { Readable } from 'node:stream'
import { AppError } from '../../../utils/app-error.js'
import { safeJoin } from '../../../utils/path-validator.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { buildJobFilePrefix, validateFileName } from './backup-jobs.domain.js'
import { markInProgress } from './backup-jobs-lifecycle.service.js'
import { getJobById } from './backup-jobs.store.js'
import { sweepExpiredJobsWithBestEffortCleanup } from './backup-multipart-cleanup.js'

export interface LocalUploadResult {
  file_path: string
  bytes_uploaded: number
  sha256: string
}

const SHA256_HEX_REGEX = /^[0-9a-fA-F]{64}$/

export async function streamLocalBackupUpload(
  jobId: string,
  projectId: number,
  rawFileName: unknown,
  stream: Readable,
  rawExpectedSha256?: string,
): Promise<LocalUploadResult> {
  const fileName = validateFileName(rawFileName)

  let expectedSha256: string | null = null
  if (rawExpectedSha256 !== undefined) {
    const trimmedSha = rawExpectedSha256.trim()
    if (!SHA256_HEX_REGEX.test(trimmedSha)) {
      throw new AppError('X-Content-SHA256 must be a 64-character hex string', 400)
    }
    expectedSha256 = trimmedSha.toLowerCase()
  }

  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if (job.project_id !== projectId) {
    throw new AppError('Backup job does not belong to this project', 403)
  }
  sweepExpiredJobsWithBestEffortCleanup(projectId)
  const fresh = getJobById(jobId)!
  if (fresh.status !== 'triggered' && fresh.status !== 'in_progress') {
    throw new AppError(`Cannot upload for job in ${fresh.status} state`, 409)
  }

  const target = getStorageTargetWithSecrets(fresh.storage_target_id)
  if (target.status !== 'active') {
    throw new AppError('Storage target is not active', 403)
  }
  if (target.type !== 'local' || !target.local_path) {
    throw new AppError('Upload endpoint is only supported for local storage targets', 400)
  }

  const jobPrefix = buildJobFilePrefix(projectId, jobId)
  const targetDir = safeJoin(target.local_path, jobPrefix.slice(0, -1))
  const realBase = await realpath(target.local_path)
  const realBasePrefix = realBase.endsWith(sep) ? realBase : realBase + sep

  // Verify the deepest existing ancestor stays within realBase before creating directories
  let probe = targetDir
  while (true) {
    try {
      const realProbe = await realpath(probe)
      if (realProbe !== realBase && !realProbe.startsWith(realBasePrefix)) {
        throw new AppError('Path escapes storage target base directory', 403)
      }
      break
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
      const parent = dirname(probe)
      if (parent === probe) break
      probe = parent
    }
  }

  try {
    await mkdir(targetDir, { recursive: true })
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new AppError('Path escapes storage target base directory', 403)
    }
    throw err
  }

  const realTargetDir = await realpath(targetDir)
  if (!realTargetDir.startsWith(realBasePrefix)) {
    throw new AppError('Path escapes storage target base directory', 403)
  }

  if (fresh.status === 'triggered') {
    markInProgress(jobId, projectId, target.id)
  }

  const relativePath = `${jobPrefix}${fileName}`
  const destPath = join(realTargetDir, fileName)
  const hash = createHash('sha256')
  let bytesUploaded = 0

  await new Promise<void>((resolvePromise, rejectPromise) => {
    const out = createWriteStream(destPath)
    let settled = false

    const fail = (err: Error) => {
      if (settled) return
      settled = true
      stream.unpipe(out)
      out.destroy()
      unlink(destPath)
        .catch(() => {})
        .finally(() => rejectPromise(err))
    }

    stream.on('data', (chunk: Buffer) => {
      bytesUploaded += chunk.length
      hash.update(chunk)
    })

    const abortUpload = () => fail(new AppError('Upload stream aborted', 499))

    stream.on('aborted', abortUpload)

    stream.on('close', () => {
      if (!stream.readableEnded) {
        abortUpload()
      }
    })

    stream.on('error', (err) => {
      fail(err)
    })

    out.on('error', (err) => {
      fail(err)
    })

    out.on('finish', () => {
      if (settled) return
      settled = true
      resolvePromise()
    })

    stream.pipe(out)
  })

  const actualSha256 = hash.digest('hex')
  if (expectedSha256 && actualSha256 !== expectedSha256) {
    await unlink(destPath).catch(() => {})
    throw new AppError('Uploaded content SHA-256 does not match X-Content-SHA256 header', 400)
  }

  return {
    file_path: relativePath,
    bytes_uploaded: bytesUploaded,
    sha256: actualSha256,
  }
}
