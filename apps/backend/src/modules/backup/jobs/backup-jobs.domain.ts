import { basename } from 'node:path'
import { AppError } from '../../../utils/app-error.js'
import { config } from '../../../config/index.js'

export const allowedTransitions: Record<string, string[]> = {
  triggered: ['in_progress', 'rejected', 'failed'],
  in_progress: ['success', 'failed'],
}

export function validateStateTransition(currentStatus: string, nextStatus: string): void {
  const allowed = allowedTransitions[currentStatus]
  if (!allowed || !allowed.includes(nextStatus)) {
    throw new AppError(
      `Cannot transition backup job from status '${currentStatus}' to '${nextStatus}'`,
      409,
    )
  }
}

export function computeLeaseExpiresAt(startedAt: string, nowMs: number = Date.now()): string {
  const leaseMs = config.backupJobLeaseMinutes * 60 * 1000
  const maxRuntimeMs = config.backupJobMaxRuntimeHours * 60 * 60 * 1000
  const startedMs = new Date(startedAt).getTime()
  const cappedMs = Math.min(nowMs + leaseMs, startedMs + maxRuntimeMs)
  return new Date(cappedMs).toISOString()
}

export function buildJobFilePrefix(projectId: number, jobId: string): string {
  return `${projectId}/${jobId}/`
}

export function validateFileName(raw: unknown): string {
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

const IDEMPOTENCY_KEY_REGEX = /^[\x21-\x7E]{1,128}$/

export function parseIdempotencyKey(raw: string | string[] | undefined): string | undefined {
  if (raw === undefined) {
    return undefined
  }
  if (Array.isArray(raw)) {
    throw new AppError('Duplicate Idempotency-Key header is not allowed', 400)
  }
  const trimmed = raw.trim()
  if (!IDEMPOTENCY_KEY_REGEX.test(trimmed)) {
    throw new AppError('Idempotency-Key must be 1 to 128 printable ASCII characters', 400)
  }
  return trimmed
}

export function isTerminalStatus(status: string): boolean {
  return status === 'success' || status === 'failed' || status === 'rejected'
}

export function isIdempotentResultMatch(
  job: {
    status: string
    file_name?: string | null
    bytes_uploaded?: number | null
    sha256?: string | null
    error_message?: string | null
  },
  data: {
    status: 'success' | 'failed'
    file_name?: string | null
    bytes_uploaded?: number | null
    sha256?: string | null
    error_message?: string | null
  },
): boolean {
  const normalizedSha256 = data.sha256 ? data.sha256.toLowerCase() : null
  return (
    job.status === data.status &&
    (job.file_name ?? null) === (data.file_name ?? null) &&
    (job.bytes_uploaded ?? null) === (data.bytes_uploaded ?? null) &&
    (job.sha256 ?? null) === normalizedSha256 &&
    (job.error_message ?? null) === (data.error_message ?? null)
  )
}
