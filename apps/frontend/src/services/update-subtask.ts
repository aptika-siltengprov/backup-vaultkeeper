import type { SubtaskResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { SubtaskRecord, UpdateSubtaskInput } from '@/types'

export async function updateSubtask(
  subtaskId: number,
  input: UpdateSubtaskInput,
  signal?: AbortSignal,
): Promise<SubtaskResult> {
  try {
    const res = await fetch(`/api/subtasks/${subtaskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })
    const data = await res.json()
    if (!res.ok) {
      const err = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: err.message || 'Failed to update subtask',
        fieldErrors: err.fieldErrors,
      }
    }
    return { success: true, data: data as SubtaskRecord }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
