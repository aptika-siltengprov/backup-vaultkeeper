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

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: errData.message || 'Failed to update project',
        fieldErrors: errData.fieldErrors,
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
