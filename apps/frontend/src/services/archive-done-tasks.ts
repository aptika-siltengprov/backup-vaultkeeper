import type { ArchiveDoneResult } from '@/services/types'

export async function archiveDoneTasks(
  projectId: number,
  signal?: AbortSignal,
): Promise<ArchiveDoneResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}/tasks/archive-done`, {
      method: 'POST',
      signal,
    })

    const data = await res.json()

    if (!res.ok) {
      const errData = data as { message?: string }
      return {
        success: false,
        error: errData.message || 'Failed to archive done tasks',
      }
    }

    return {
      success: true,
      archivedCount: (data as { archivedCount: number }).archivedCount,
    }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
