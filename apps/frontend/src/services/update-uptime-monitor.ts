import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function updateUptimeMonitor(
  id: number,
  input: Record<string, unknown>,
): Promise<MutationResult<UptimeMonitor>> {
  try {
    const res = await fetch(`/api/uptime/monitors/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to update monitor',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeMonitorResponse(body as RawUptimeMonitorResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
