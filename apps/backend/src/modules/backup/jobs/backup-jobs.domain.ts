import { AppError } from '../../../utils/app-error.js'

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
