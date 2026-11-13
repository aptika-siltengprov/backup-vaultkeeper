import type { CreateProjectInput, Project } from '@/types'
import type { ProjectResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'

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

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      const message = errData.message || 'Failed to create project'
      const fieldErrors =
        res.status === 409 ? { ...errData.fieldErrors, key: [message] } : errData.fieldErrors
      return {
        success: false,
        error: message,
        fieldErrors,
      }
    }

    const data = await res.json()
    return {
      success: true,
      data: data as Project,
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
