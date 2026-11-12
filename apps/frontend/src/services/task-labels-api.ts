import type { TaskLabelResult, VoidResult } from '@/services/types'
import type { CreateTaskLabelInput, TaskLabelRecord, UpdateTaskLabelInput } from '@/types'

export async function fetchTaskLabels(signal?: AbortSignal): Promise<TaskLabelRecord[]> {
  const res = await fetch('/api/task-labels', { signal })
  if (!res.ok) throw new Error('Failed to fetch task labels')
  return (await res.json()) as TaskLabelRecord[]
}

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
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}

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
    const data = await res.json()
    if (!res.ok) {
      const err = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: err.message || 'Failed to update label',
        fieldErrors: err.fieldErrors,
      }
    }
    return { success: true, data: data as TaskLabelRecord }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}

export async function deleteTaskLabel(labelId: number, signal?: AbortSignal): Promise<VoidResult> {
  try {
    const res = await fetch(`/api/task-labels/${labelId}`, {
      method: 'DELETE',
      signal,
    })
    if (!res.ok) {
      let message = 'Failed to delete label'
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
