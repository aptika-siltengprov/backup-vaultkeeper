import type { SubtaskResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { CreateSubtaskInput, SubtaskRecord } from '@/types'

export async function createSubtask(
  taskId: number,
  input: CreateSubtaskInput,
  signal?: AbortSignal,
): Promise<SubtaskResult> {
  try {
    const res = await fetch(`/api/tasks/${taskId}/subtasks`, {
      method: 'POST',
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
        error: err.message || 'Failed to create subtask',
        fieldErrors: err.fieldErrors,
      }
    }
    const data = await res.json()
    return { success: true, data: data as SubtaskRecord }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
