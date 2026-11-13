import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export interface BulkUptimeMonitorsResult {
  count: number
}

export async function bulkUptimeMonitors(input: {
  monitorIds: number[]
  action: string
  tags?: string[]
}): Promise<MutationResult<BulkUptimeMonitorsResult>> {
  return apiMutate<BulkUptimeMonitorsResult>('/api/uptime/monitors/bulk', {
    method: 'POST',
    body: input,
    fallbackError: 'Failed bulk monitor action',
  })
}
