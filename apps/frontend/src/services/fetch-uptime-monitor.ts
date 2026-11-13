import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'

export async function fetchUptimeMonitor(id: number, signal?: AbortSignal): Promise<UptimeMonitor> {
  const res = await fetch(`/api/uptime/monitors/${id}`, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime monitor')
  }
  const raw = (await res.json()) as RawUptimeMonitorResponse
  return mapUptimeMonitorResponse(raw)
}
