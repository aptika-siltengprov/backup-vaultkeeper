import type { TaskLabelResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { CreateTaskLabelInput, TaskLabelRecord } from '@/types'

export async function createTaskLabel(
  input: CreateTaskLabelInput,
  signal?: AbortSignal,
): Promise<TaskLabelResult> {
  try {
    const res = await fetch('/api/task-labels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })
    const data = await res.json()
    if (!res.ok) {
      const err = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: err.message || 'Failed to create label',
        fieldErrors: err.fieldErrors,
      }
    }
    return { success: true, data: data as TaskLabelRecord }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
