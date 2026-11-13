import type { MutationResult } from '@/services/types'

export async function deleteUptimeProject(
  id: number,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/projects/${id}`, {
      method: 'DELETE',
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        message?: string
        error?: string
      }
      return { success: false, error: body.message || body.error || 'Failed to delete project' }
    }
    const body = await res.json()
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
