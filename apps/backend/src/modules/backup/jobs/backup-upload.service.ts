import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, realpath, unlink } from 'node:fs/promises'
import { basename, join, resolve, sep } from 'node:path'
import type { Readable } from 'node:stream'
import { AppError } from '../../../utils/app-error.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { getJobById, markInProgress } from './backup-jobs.store.js'

export interface LocalUploadResult {
  file_path: string
  bytes_uploaded: number
  sha256: string
}

function validateFileName(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new AppError('file_name query parameter is required', 400)
  }
  const trimmed = raw.trim()
  if (
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0') ||
    trimmed === '.' ||
    trimmed === '..' ||
    basename(trimmed) !== trimmed
  ) {
    throw new AppError('file_name must be a valid basename', 400)
  }
  return trimmed
}

export async function streamLocalBackupUpload(
  jobId: string,
  projectId: number,
  rawFileName: unknown,
  stream: Readable,
): Promise<LocalUploadResult> {
  const fileName = validateFileName(rawFileName)

  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if (job.project_id !== projectId) {
    throw new AppError('Backup job does not belong to this project', 403)
  }
  if (job.status !== 'triggered' && job.status !== 'in_progress') {
    throw new AppError(`Cannot upload for job in ${job.status} state`, 409)
  }

  const target = getStorageTargetWithSecrets(job.storage_target_id)
  if (target.status !== 'active') {
    throw new AppError('Storage target is not active', 403)
  }
  if (target.type !== 'local' || !target.local_path) {
    throw new AppError('Upload endpoint is only supported for local storage targets', 400)
  }

  if (job.status === 'triggered') {
    markInProgress(jobId, projectId, target.id)
  }

  const basePath = resolve(target.local_path)
  const relDir = join(String(projectId), jobId)
  const targetDir = resolve(basePath, relDir)
  await mkdir(targetDir, { recursive: true })

  const [realBase, realDir] = await Promise.all([realpath(basePath), realpath(targetDir)])
  if (realDir !== realBase && !realDir.startsWith(realBase + sep)) {
    throw new AppError('Invalid upload path: outside storage target base path', 403)
  }

  const destPath = join(realDir, fileName)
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

    stream.on('aborted', () => {
      fail(new AppError('Upload stream aborted', 499))
    })

    stream.on('close', () => {
      if (!stream.readableEnded) {
        fail(new AppError('Upload stream aborted', 499))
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

  return {
    file_path: `${projectId}/${jobId}/${fileName}`,
    bytes_uploaded: bytesUploaded,
    sha256: hash.digest('hex'),
  }
}
