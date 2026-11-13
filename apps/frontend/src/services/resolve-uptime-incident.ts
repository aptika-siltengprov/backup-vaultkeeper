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
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to resolve incident' }
    }
    return { success: true, data: mapUptimeIncidentResponse(body as RawIncident) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
