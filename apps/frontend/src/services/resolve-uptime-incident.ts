import type { Incident, RawIncident } from '@/types/uptime'
import { mapUptimeIncidentResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function resolveUptimeIncident(
  incidentId: number,
  payload?: { message?: string },
): Promise<MutationResult<Incident>> {
  try {
    const res = await fetch(`/api/uptime/incidents/${incidentId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? {}),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        message?: string
        error?: string
      }
      return { success: false, error: body.message || body.error || 'Failed to resolve incident' }
    }
    const body = await res.json()
    return { success: true, data: mapUptimeIncidentResponse(body as RawIncident) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
