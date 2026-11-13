import type { ArchiveDoneResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'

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
