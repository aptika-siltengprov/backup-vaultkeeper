import type { Project, UpdateProjectInput } from '@/types'
import type { ProjectResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'

export async function updateProject(
  projectId: number,
  input: UpdateProjectInput,
  signal?: AbortSignal,
): Promise<ProjectResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })

    const data = await res.json()

    if (!res.ok) {
      const errData = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: errData.message || 'Failed to update project',
        fieldErrors: errData.fieldErrors,
      }
    }

    return {
      success: true,
      data: data as Project,
    }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
