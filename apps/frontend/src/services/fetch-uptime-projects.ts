import type { RawUptimeProjectResponse, UptimeProject } from '@/types/uptime'
import { mapUptimeProjectResponse } from '@/types/uptime'

export async function fetchUptimeProjects(signal?: AbortSignal): Promise<UptimeProject[]> {
  const res = await fetch('/api/uptime/projects', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime projects')
  }
  const raw = (await res.json()) as RawUptimeProjectResponse[]
  return raw.map(mapUptimeProjectResponse)
}
