import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'

export interface MonitorFilterParams {
  search?: string
  state?: string
  projectId?: number
  serviceId?: number
  environment?: string
  tag?: string
  type?: string
}

export async function fetchUptimeMonitors(
  params?: MonitorFilterParams,
  signal?: AbortSignal,
): Promise<UptimeMonitor[]> {
  const query = new URLSearchParams()
  if (params) {
    if (params.search) query.set('search', params.search)
    if (params.state) query.set('state', params.state)
    if (params.projectId) query.set('projectId', String(params.projectId))
    if (params.serviceId) query.set('serviceId', String(params.serviceId))
    if (params.environment) query.set('environment', params.environment)
    if (params.tag) query.set('tag', params.tag)
    if (params.type) query.set('type', params.type)
  }
  const qs = query.toString()
  const url = qs ? `/api/uptime/monitors?${qs}` : '/api/uptime/monitors'

  const res = await fetch(url, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime monitors')
  }
  const raw = (await res.json()) as RawUptimeMonitorResponse[]
  return raw.map(mapUptimeMonitorResponse)
}
