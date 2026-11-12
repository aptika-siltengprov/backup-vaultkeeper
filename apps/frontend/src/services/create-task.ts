import type { TaskResult } from '@/services/types'
import type { CreateTaskInput, TaskRecord } from '@/types'

export async function createTask(
  projectId: number,
  input: CreateTaskInput,
  signal?: AbortSignal,
): Promise<TaskResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    const data = await res.json()

    if (!res.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: errData.message || 'Failed to create task',
        fieldErrors: errData.fieldErrors,
      }
    }

    return {
      success: true,
      data: data as TaskRecord,
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
