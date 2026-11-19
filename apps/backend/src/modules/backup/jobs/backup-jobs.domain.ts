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
