import type { CreateProjectInput, Project } from '@/types'
import type { ProjectResult } from '@/services/types'

export async function createProject(
  input: CreateProjectInput,
  signal?: AbortSignal,
): Promise<ProjectResult> {
  try {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    const data = await res.json()

    if (!res.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      const message = errData.message || 'Failed to create project'
      const fieldErrors =
        res.status === 409 ? { ...errData.fieldErrors, key: [message] } : errData.fieldErrors
      return {
        success: false,
        error: message,
        fieldErrors,
      }
    }

    return {
      success: true,
      data: data as Project,
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
