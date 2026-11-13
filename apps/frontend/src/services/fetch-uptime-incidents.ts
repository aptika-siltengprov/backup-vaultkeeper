import type { Incident, RawIncident } from '@/types/uptime'
import { mapUptimeIncidentResponse } from '@/types/uptime'

export interface IncidentFilterParams {
  status?: string
  monitorId?: number
  projectId?: number
}

export async function fetchUptimeIncidents(
  params?: IncidentFilterParams,
  signal?: AbortSignal,
): Promise<Incident[]> {
  const query = new URLSearchParams()
  if (params) {
    if (params.status) query.set('status', params.status)
    if (params.monitorId) query.set('monitorId', String(params.monitorId))
    if (params.projectId) query.set('projectId', String(params.projectId))
  }
  const qs = query.toString()
  const url = qs ? `/api/uptime/incidents?${qs}` : '/api/uptime/incidents'

  const res = await fetch(url, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime incidents')
  }
  const raw = (await res.json()) as RawIncident[]
  return raw.map(mapUptimeIncidentResponse)
}
