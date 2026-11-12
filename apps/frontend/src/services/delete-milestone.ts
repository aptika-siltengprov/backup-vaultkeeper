import type { VoidResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'

export async function deleteMilestone(
  milestoneId: number,
  signal?: AbortSignal,
): Promise<VoidResult> {
  try {
    const res = await fetch(`/api/milestones/${milestoneId}`, {
      method: 'DELETE',
      signal,
    })
    if (!res.ok) {
      let message = 'Failed to delete milestone'
      try {
        const data = (await res.json()) as { message?: string }
        if (data.message) message = data.message
      } catch {
        // Ignore non-JSON error body
      }
      return { success: false, error: message }
    }
    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
