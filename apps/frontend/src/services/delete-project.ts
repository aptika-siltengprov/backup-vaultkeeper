import type { DeleteProjectResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'

export async function deleteProject(
  projectId: number,
  signal?: AbortSignal,
): Promise<DeleteProjectResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'DELETE',
      signal,
    })

    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { message?: string }
      return {
        success: false,
        error: data.message || 'Failed to delete project',
      }
    }

    return { success: true }
  } catch (err: unknown) {
    return toServiceError(err)
  }
}
