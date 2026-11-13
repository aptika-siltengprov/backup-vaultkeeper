import type { Incident, RawIncident } from '@/types/uptime'
import { mapUptimeIncidentResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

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
