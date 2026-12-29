import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'
import type {
  CreateTaskCommentInput,
  TaskCommentRecord,
  UpdateTaskCommentInput,
} from '../types/task'

export type TaskCommentResult = ActionResult<TaskCommentRecord>

async function parseErrorResponse(
  res: Response,
  fallbackMessage: string,
): Promise<{ error: string; fieldErrors?: Record<string, string[]> }> {
  const err = (await res.json().catch(() => ({}))) as {
    message?: string
    fieldErrors?: Record<string, string[]>
  }
  return {
    error: err.message || fallbackMessage,
    fieldErrors: err.fieldErrors,
  }
}

export async function fetchTaskComments(
  taskId: number,
  signal?: AbortSignal,
): Promise<TaskCommentRecord[]> {
  const res = await fetch(`/api/tasks/${taskId}/comments`, { signal })
  if (!res.ok) throw new Error('Failed to fetch task comments')
  return (await res.json()) as TaskCommentRecord[]
}

export async function createTaskComment(
  taskId: number,
  input: CreateTaskCommentInput,
  signal?: AbortSignal,
): Promise<TaskCommentResult> {
  try {
    const res = await fetch(`/api/tasks/${taskId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })
    if (!res.ok) {
      return { success: false, ...(await parseErrorResponse(res, 'Failed to post comment')) }
    }
    const data = await res.json()
    return { success: true, data: data as TaskCommentRecord }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function updateTaskComment(
  commentId: number,
  input: UpdateTaskCommentInput,
  signal?: AbortSignal,
): Promise<TaskCommentResult> {
  try {
    const res = await fetch(`/api/comments/${commentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })
    if (!res.ok) {
      return { success: false, ...(await parseErrorResponse(res, 'Failed to update comment')) }
    }
    const data = await res.json()
    return { success: true, data: data as TaskCommentRecord }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}

export async function deleteTaskComment(
  commentId: number,
  signal?: AbortSignal,
): Promise<VoidResult> {
  try {
    const res = await fetch(`/api/comments/${commentId}`, {
      method: 'DELETE',
      signal,
    })
    if (!res.ok) {
      const { error } = await parseErrorResponse(res, 'Failed to delete comment')
      return { success: false, error }
    }
    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
