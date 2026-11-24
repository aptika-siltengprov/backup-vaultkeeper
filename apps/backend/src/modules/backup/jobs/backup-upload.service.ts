import { createHash, randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, realpath, rename, unlink } from 'node:fs/promises'
import { dirname, join, sep } from 'node:path'
import type { Readable } from 'node:stream'
import { config } from '../../../config/index.js'
import { AppError } from '../../../utils/app-error.js'
import { safeJoin } from '../../../utils/path-validator.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { buildJobFilePrefix, validateFileName } from './backup-jobs.domain.js'
import { markInProgress } from './backup-jobs-lifecycle.service.js'
import { refreshActiveJobLease } from './backup-jobs-lease.store.js'
import { getJobById } from './backup-jobs.store.js'
import { sweepExpiredJobsWithBestEffortCleanup } from './backup-multipart-cleanup.js'

export interface LocalUploadResult {
  file_path: string
  bytes_uploaded: number
  sha256: string
}

export interface LocalUploadOptions {
  rawContentLength?: string
  maxBytes?: number
  leaseRenewalIntervalMs?: number
}

const SHA256_HEX_REGEX = /^[0-9a-fA-F]{64}$/
const DEFAULT_LEASE_RENEWAL_INTERVAL_MS = 60_000

export async function streamLocalBackupUpload(
  jobId: string,
  projectId: number,
  rawFileName: unknown,
  stream: Readable,
  rawExpectedSha256?: string,
  options?: LocalUploadOptions,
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

  const maxBytes = options?.maxBytes ?? config.backupLocalUploadMaxBytes
  const leaseRenewalIntervalMs =
    options?.leaseRenewalIntervalMs ?? DEFAULT_LEASE_RENEWAL_INTERVAL_MS

  if (maxBytes > 0 && options?.rawContentLength !== undefined) {
    const declaredLength = Number(options.rawContentLength)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new AppError(`Upload exceeds maximum allowed size of ${maxBytes} bytes`, 413)
    }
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
  const tempPath = join(realTargetDir, `.${fileName}.${randomUUID()}.tmp`)
  const hash = createHash('sha256')
  let bytesUploaded = 0
  let lastLeaseCheckMs = Date.now()

  await new Promise<void>((resolvePromise, rejectPromise) => {
    const out = createWriteStream(tempPath)
    let settled = false

    const fail = (err: Error) => {
      if (settled) return
      settled = true
      stream.unpipe(out)
      out.destroy()
      unlink(tempPath)
        .catch(() => {})
        .finally(() => rejectPromise(err))
    }

    stream.on('data', (chunk: Buffer) => {
      if (settled) return
      bytesUploaded += chunk.length
      if (maxBytes > 0 && bytesUploaded > maxBytes) {
        fail(new AppError(`Upload exceeds maximum allowed size of ${maxBytes} bytes`, 413))
        return
      }
      hash.update(chunk)

      const nowMs = Date.now()
      if (nowMs - lastLeaseCheckMs >= leaseRenewalIntervalMs) {
        lastLeaseCheckMs = nowMs
        const current = getJobById(jobId)
        if (!current || (current.status !== 'triggered' && current.status !== 'in_progress')) {
          fail(
            new AppError(
              `Upload aborted because job is in '${current?.status ?? 'missing'}' state`,
              409,
            ),
          )
          return
        }
        refreshActiveJobLease(current)
      }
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
    await unlink(tempPath).catch(() => {})
    throw new AppError('Uploaded content SHA-256 does not match X-Content-SHA256 header', 400)
  }

  const currentOnComplete = getJobById(jobId)
  if (
    !currentOnComplete ||
    (currentOnComplete.status !== 'triggered' && currentOnComplete.status !== 'in_progress')
  ) {
    await unlink(tempPath).catch(() => {})
    throw new AppError(
      `Cannot finalize upload for job in '${currentOnComplete?.status ?? 'missing'}' state`,
      409,
    )
  }
  refreshActiveJobLease(currentOnComplete)

  try {
    await rename(tempPath, destPath)
  } catch (err) {
    await unlink(tempPath).catch(() => {})
    throw err
  }

  return {
    file_path: relativePath,
    bytes_uploaded: bytesUploaded,
    sha256: actualSha256,
  }
}
