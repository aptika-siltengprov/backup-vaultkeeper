import type { SubtaskResult, VoidResult } from '@/services/types'
import type { CreateSubtaskInput, SubtaskRecord, UpdateSubtaskInput } from '@/types'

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
    const data = await res.json()
    if (!res.ok) {
      const err = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: err.message || 'Failed to create subtask',
        fieldErrors: err.fieldErrors,
      }
    }
    return { success: true, data: data as SubtaskRecord }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}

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
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}

export async function deleteSubtask(subtaskId: number, signal?: AbortSignal): Promise<VoidResult> {
  try {
    const res = await fetch(`/api/subtasks/${subtaskId}`, {
      method: 'DELETE',
      signal,
    })
    if (!res.ok) {
      let message = 'Failed to delete subtask'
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
