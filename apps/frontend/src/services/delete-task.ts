import type { VoidResult } from '@/services/types'

export async function deleteTask(taskId: number, signal?: AbortSignal): Promise<VoidResult> {
  try {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'DELETE',
      signal,
    })

    if (!res.ok) {
      let message = 'Failed to delete task'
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
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
