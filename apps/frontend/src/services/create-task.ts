import type { TaskResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { CreateTaskInput, TaskRecord } from '@/types'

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
