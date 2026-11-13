import type { RawUptimeProjectResponse, UptimeProject } from '@/types/uptime'
import { mapUptimeProjectResponse } from '@/types/uptime'

export async function fetchUptimeProject(id: number, signal?: AbortSignal): Promise<UptimeProject> {
  const res = await fetch(`/api/uptime/projects/${id}`, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime project')
  }
  const raw = (await res.json()) as RawUptimeProjectResponse
  return mapUptimeProjectResponse(raw)
}
