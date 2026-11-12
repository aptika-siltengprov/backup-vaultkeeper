import type { Incident, RawIncident } from '@/types/uptime'
import { mapUptimeIncidentResponse } from '@/types/uptime'
import type { MutationResult } from './uptime-projects'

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

export async function createUptimeIncident(input: {
  monitorId: number
  cause: string
}): Promise<MutationResult<Incident>> {
  try {
    const res = await fetch('/api/uptime/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        monitor_id: input.monitorId,
        cause: input.cause,
      }),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to create incident',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeIncidentResponse(body as RawIncident) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function addUptimeIncidentNote(
  incidentId: number,
  note: string,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/incidents/${incidentId}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to add note' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function resolveUptimeIncident(incidentId: number): Promise<MutationResult<Incident>> {
  try {
    const res = await fetch(`/api/uptime/incidents/${incidentId}/resolve`, {
      method: 'POST',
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
