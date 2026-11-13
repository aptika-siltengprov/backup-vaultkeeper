import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function deleteUptimeProject(
  id: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/uptime/projects/${id}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete project',
  })
}
