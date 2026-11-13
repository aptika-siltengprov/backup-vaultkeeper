import type { MutationResult } from '@/services/types'

export async function deleteUptimeService(
  serviceId: number,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/services/${serviceId}`, {
      method: 'DELETE',
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to delete service' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
