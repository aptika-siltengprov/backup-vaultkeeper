import type { RawUptimeServiceResponse, UptimeService } from '@/types/uptime'
import { mapUptimeServiceResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function createUptimeService(
  projectId: number,
  input: { name: string; slug?: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  return apiMutate<UptimeService, RawUptimeServiceResponse>(
    `/api/uptime/projects/${projectId}/services`,
    {
      method: 'POST',
      body: input,
      fallbackError: 'Failed to create service',
      transform: mapUptimeServiceResponse,
    },
  )
}
