import type { TaskLabelResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { TaskLabelRecord, UpdateTaskLabelInput } from '@/types'

export async function updateTaskLabel(
  labelId: number,
  input: UpdateTaskLabelInput,
  signal?: AbortSignal,
): Promise<TaskLabelResult> {
  try {
    const res = await fetch(`/api/task-labels/${labelId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: err.message || 'Failed to update label',
        fieldErrors: err.fieldErrors,
      }
    }
    const data = await res.json()
    return { success: true, data: data as TaskLabelRecord }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
