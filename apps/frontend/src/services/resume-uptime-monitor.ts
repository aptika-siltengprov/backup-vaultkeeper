import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function resumeUptimeMonitor(id: number): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>(`/api/uptime/monitors/${id}/resume`, {
    method: 'POST',
    fallbackError: 'Failed to resume monitor',
    transform: mapUptimeMonitorResponse,
  })
}
