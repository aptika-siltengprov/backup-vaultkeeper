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

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: errData.message || 'Failed to update task',
        fieldErrors: errData.fieldErrors,
      }
    }

    const data = await res.json()
    return {
      success: true,
      data: data as TaskRecord,
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
