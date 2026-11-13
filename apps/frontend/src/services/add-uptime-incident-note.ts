import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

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
