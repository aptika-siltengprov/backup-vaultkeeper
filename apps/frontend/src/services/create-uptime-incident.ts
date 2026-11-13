import type { Incident, RawIncident } from '@/types/uptime'
import { mapUptimeIncidentResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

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
