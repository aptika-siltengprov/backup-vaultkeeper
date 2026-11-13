import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function createUptimeMonitor(
  input: Record<string, unknown>,
): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>('/api/uptime/monitors', {
    method: 'POST',
    body: input,
    fallbackError: 'Failed to create monitor',
    transform: mapUptimeMonitorResponse,
  })
}
