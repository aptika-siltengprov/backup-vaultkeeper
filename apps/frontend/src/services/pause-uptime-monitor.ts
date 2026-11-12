import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function pauseUptimeMonitor(id: number): Promise<MutationResult<UptimeMonitor>> {
  try {
    const res = await fetch(`/api/uptime/monitors/${id}/pause`, {
      method: 'POST',
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to pause monitor' }
    }
    return { success: true, data: mapUptimeMonitorResponse(body as RawUptimeMonitorResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
