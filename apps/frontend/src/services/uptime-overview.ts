import type { RawUptimeOverviewResponse, UptimeOverview } from '@/types/uptime'
import { mapUptimeOverviewResponse } from '@/types/uptime'

export async function fetchUptimeOverview(signal?: AbortSignal): Promise<UptimeOverview> {
  const res = await fetch('/api/uptime/overview', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime overview')
  }
  const raw = (await res.json()) as RawUptimeOverviewResponse
  return mapUptimeOverviewResponse(raw)
}
