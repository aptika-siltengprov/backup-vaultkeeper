import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function deleteUptimeMonitor(
  id: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/uptime/monitors/${id}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete monitor',
  })
}
