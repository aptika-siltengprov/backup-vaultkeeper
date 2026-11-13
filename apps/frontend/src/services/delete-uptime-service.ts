import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function deleteUptimeService(
  serviceId: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/uptime/services/${serviceId}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete service',
  })
}
