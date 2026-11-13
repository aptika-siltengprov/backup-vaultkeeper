import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function updateUptimeMonitor(
  id: number,
  input: Record<string, unknown>,
): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>(`/api/uptime/monitors/${id}`, {
    method: 'PUT',
    body: input,
    fallbackError: 'Failed to update monitor',
    transform: mapUptimeMonitorResponse,
  })
}
