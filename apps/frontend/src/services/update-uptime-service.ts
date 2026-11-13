import type { RawUptimeServiceResponse, UptimeService } from '@/types/uptime'
import { mapUptimeServiceResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function updateUptimeService(
  serviceId: number,
  input: { name?: string; slug?: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  return apiMutate<UptimeService, RawUptimeServiceResponse>(`/api/uptime/services/${serviceId}`, {
    method: 'PUT',
    body: input,
    fallbackError: 'Failed to update service',
    transform: mapUptimeServiceResponse,
  })
}
