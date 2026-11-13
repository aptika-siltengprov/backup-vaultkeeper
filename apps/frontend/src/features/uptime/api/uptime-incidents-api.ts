import type { Incident, RawIncident } from '../types/index.js'
import { mapUptimeIncidentResponse } from '../types/index.js'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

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

export interface CreateIncidentInput {
  monitorId: number
  title?: string
  cause?: string
  severity?: 'down' | 'degraded'
  message?: string
}

export async function createUptimeIncident(
  input: CreateIncidentInput,
): Promise<MutationResult<Incident>> {
  return apiMutate<Incident, RawIncident>('/api/uptime/incidents', {
    method: 'POST',
    body: {
      monitorId: input.monitorId,
      title: input.title || input.cause || 'Manual Incident',
      severity: input.severity || 'down',
      ...(input.message ? { message: input.message } : {}),
    },
    fallbackError: 'Failed to create incident',
    transform: mapUptimeIncidentResponse,
  })
}

export async function resolveUptimeIncident(
  incidentId: number,
  payload?: { message?: string },
): Promise<MutationResult<Incident>> {
  return apiMutate<Incident, RawIncident>(`/api/uptime/incidents/${incidentId}/resolve`, {
    method: 'POST',
    body: payload ?? {},
    fallbackError: 'Failed to resolve incident',
    transform: mapUptimeIncidentResponse,
  })
}

export async function addUptimeIncidentNote(
  incidentId: number,
  note: string,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/uptime/incidents/${incidentId}/notes`, {
    method: 'POST',
    body: { message: note },
    fallbackError: 'Failed to add note',
  })
}
