import type { UptimeOverview } from '../types/index.js'
import { mapUptimeOverviewResponse } from '../types/index.js'

export async function fetchUptimeOverview(signal?: AbortSignal): Promise<UptimeOverview> {
  const res = await fetch('/api/uptime/overview', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime overview')
  }
  const raw = await res.json()
  return mapUptimeOverviewResponse(raw)
}
