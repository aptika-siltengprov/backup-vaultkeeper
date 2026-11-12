import type { TaskResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { TaskRecord, UpdateTaskInput } from '@/types'

export async function updateTask(
  taskId: number,
  input: UpdateTaskInput,
  signal?: AbortSignal,
): Promise<TaskResult> {
  try {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    const data = await res.json()

    if (!res.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: errData.message || 'Failed to update task',
        fieldErrors: errData.fieldErrors,
      }
    }

    return {
      success: true,
      data: data as TaskRecord,
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
