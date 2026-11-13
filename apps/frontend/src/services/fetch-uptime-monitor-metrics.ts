import type { MonitorMetrics, RawMonitorMetricsResponse } from '@/types/uptime'
import { mapMonitorMetricsResponse } from '@/types/uptime'

export interface FetchMonitorMetricsOptions {
  rawWindow?: '24h' | '7d' | '14d'
  hourlyWindow?: '30d' | '90d' | '1y'
}

export async function fetchUptimeMonitorMetrics(
  monitorId: number,
  options?: FetchMonitorMetricsOptions,
  signal?: AbortSignal,
): Promise<MonitorMetrics> {
  const query = new URLSearchParams()
  if (options?.rawWindow) {
    query.set('raw_window', options.rawWindow)
  }
  if (options?.hourlyWindow) {
    query.set('hourly_window', options.hourlyWindow)
  }

  const qs = query.toString()
  const url = qs
    ? `/api/uptime/monitors/${monitorId}/metrics?${qs}`
    : `/api/uptime/monitors/${monitorId}/metrics`

  const res = await fetch(url, { signal })
  if (!res.ok) {
    throw new Error(`Failed to fetch monitor metrics for monitor ${monitorId}`)
  }

  const raw = (await res.json()) as RawMonitorMetricsResponse
  return mapMonitorMetricsResponse(raw)
}
