import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function createUptimeMonitor(
  input: Record<string, unknown>,
): Promise<MutationResult<UptimeMonitor>> {
  try {
    const res = await fetch('/api/uptime/monitors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to create monitor',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeMonitorResponse(body as RawUptimeMonitorResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
