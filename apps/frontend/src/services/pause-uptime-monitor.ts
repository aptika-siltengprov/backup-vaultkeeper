import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function pauseUptimeMonitor(id: number): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>(`/api/uptime/monitors/${id}/pause`, {
    method: 'POST',
    fallbackError: 'Failed to pause monitor',
    transform: mapUptimeMonitorResponse,
  })
}
