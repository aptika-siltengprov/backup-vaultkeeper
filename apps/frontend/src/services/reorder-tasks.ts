import type { ReorderTasksResult } from '@/services/types'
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
      const errData = (await res.json()) as { message?: string }
      return {
        success: false,
        error: errData.message || 'Failed to reorder tasks',
      }
    }

    return { success: true }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
