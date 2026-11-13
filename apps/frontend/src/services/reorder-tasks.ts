import type { ReorderTasksResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { ReorderTasksInput } from '@/types'

export async function reorderTasks(
  projectId: number,
  input: ReorderTasksInput,
  signal?: AbortSignal,
): Promise<ReorderTasksResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}/tasks/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { message?: string }
      return {
        success: false,
        error: errData.message || 'Failed to reorder tasks',
      }
    }

    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
