import type {
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  SubtaskRecord,
  TaskDetailRecord,
  TaskRecord,
  TaskWithProjectRecord,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../types/task'
import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'

export type TaskResult = ActionResult<TaskRecord>
export type SubtaskResult = ActionResult<SubtaskRecord>
export type ReorderTasksResult = VoidResult

export type ArchiveDoneResult =
  { success: true; archivedCount: number } | { success: false; error: string }

export async function fetchAllTasks(signal?: AbortSignal): Promise<TaskWithProjectRecord[]> {
  const res = await fetch('/api/tasks', { signal })
  if (!res.ok) throw new Error('Failed to fetch tasks')
  return (await res.json()) as TaskWithProjectRecord[]
}

export async function fetchProjectTasks(
  projectId: number,
  archived = false,
  signal?: AbortSignal,
): Promise<TaskRecord[]> {
  const query = archived ? '?archived=true' : ''
  const res = await fetch(`/api/projects/${projectId}/tasks${query}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch project tasks')
  return (await res.json()) as TaskRecord[]
}

export async function fetchTask(
  taskIdOrKey: string | number,
  signal?: AbortSignal,
): Promise<TaskDetailRecord> {
  const res = await fetch(`/api/tasks/${encodeURIComponent(String(taskIdOrKey))}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch task')
  return (await res.json()) as TaskDetailRecord
}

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

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: errData.message || 'Failed to create task',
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

export async function deleteTask(taskId: number, signal?: AbortSignal): Promise<VoidResult> {
  try {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'DELETE',
      signal,
    })

    if (!res.ok) {
      let message = 'Failed to delete task'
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

export async function reorderTasks(
  projectId: number,
  input: ReorderTasksInput,
  signal?: AbortSignal,
): Promise<ReorderTasksResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}/tasks/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { message?: string }
      return {
        success: false,
        error: errData.message || 'Failed to reorder tasks',
      }
    }

    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function archiveDoneTasks(
  projectId: number,
  signal?: AbortSignal,
): Promise<ArchiveDoneResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}/tasks/archive-done`, {
      method: 'POST',
      signal,
    })

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { message?: string }
      return {
        success: false,
        error: errData.message || 'Failed to archive done tasks',
      }
    }

    const data = await res.json()
    return {
      success: true,
      archivedCount: (data as { archivedCount: number }).archivedCount,
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function fetchArchivedTasks(
  projectId?: number,
  signal?: AbortSignal,
): Promise<TaskWithProjectRecord[]> {
  const query = projectId !== undefined ? `?projectId=${projectId}` : ''
  const res = await fetch(`/api/tasks/archived${query}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch archived tasks')
  return (await res.json()) as TaskWithProjectRecord[]
}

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
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: err.message || 'Failed to update subtask',
        fieldErrors: err.fieldErrors,
      }
    }
    const data = await res.json()
    return { success: true, data: data as SubtaskRecord }
  } catch (err: unknown) {
    return toServiceError(err)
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
    return toServiceError(err)
  }
}
