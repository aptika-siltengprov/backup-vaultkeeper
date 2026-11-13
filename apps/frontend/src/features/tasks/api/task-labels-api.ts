import type {
  CreateTaskLabelInput,
  TaskLabelRecord,
  UpdateTaskLabelInput,
} from '../types/task-label'
import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'

export type TaskLabelResult = ActionResult<TaskLabelRecord>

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
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: err.message || 'Failed to create label',
        fieldErrors: err.fieldErrors,
      }
    }
    const data = await res.json()
    return { success: true, data: data as TaskLabelRecord }
  } catch (err: unknown) {
    return toServiceError(err)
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
    return toServiceError(err)
  }
}
