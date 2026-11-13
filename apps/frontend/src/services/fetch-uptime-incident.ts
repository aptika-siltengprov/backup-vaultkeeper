import type { Incident, RawIncident } from '@/types/uptime'
import { mapUptimeIncidentResponse } from '@/types/uptime'

export async function fetchUptimeIncident(
  incidentId: number,
  signal?: AbortSignal,
): Promise<Incident> {
  const res = await fetch(`/api/uptime/incidents/${incidentId}`, { signal })
  if (!res.ok) {
    throw new Error(`Failed to fetch incident ${incidentId}`)
  }
  const raw = (await res.json()) as RawIncident
  return mapUptimeIncidentResponse(raw)
}
