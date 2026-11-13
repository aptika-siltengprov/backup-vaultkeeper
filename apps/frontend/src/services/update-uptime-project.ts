import type { RawUptimeProjectResponse, UptimeProject } from '@/types/uptime'
import { mapUptimeProjectResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function updateUptimeProject(
  id: number,
  input: { name: string; slug: string; description?: string | null },
): Promise<MutationResult<UptimeProject>> {
  return apiMutate<UptimeProject, RawUptimeProjectResponse>(`/api/uptime/projects/${id}`, {
    method: 'PUT',
    body: input,
    fallbackError: 'Failed to update project',
    transform: mapUptimeProjectResponse,
  })
}
