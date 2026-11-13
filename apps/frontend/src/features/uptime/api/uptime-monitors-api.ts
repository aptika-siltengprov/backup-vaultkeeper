import type {
  CreateUptimeMonitorInput,
  MonitorMetrics,
  RawMonitorMetricsResponse,
  RawUptimeMonitorResponse,
  UpdateUptimeMonitorInput,
  UptimeMonitor,
} from '../types/index.js'
import { mapMonitorMetricsResponse, mapUptimeMonitorResponse } from '../types/index.js'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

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

export async function fetchUptimeMonitor(id: number, signal?: AbortSignal): Promise<UptimeMonitor> {
  const res = await fetch(`/api/uptime/monitors/${id}`, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime monitor')
  }
  const raw = (await res.json()) as RawUptimeMonitorResponse
  return mapUptimeMonitorResponse(raw)
}

export async function createUptimeMonitor(
  input: CreateUptimeMonitorInput,
): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>('/api/uptime/monitors', {
    method: 'POST',
    body: input,
    fallbackError: 'Failed to create monitor',
    transform: mapUptimeMonitorResponse,
  })
}

export async function updateUptimeMonitor(
  id: number,
  input: UpdateUptimeMonitorInput,
): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>(`/api/uptime/monitors/${id}`, {
    method: 'PUT',
    body: input,
    fallbackError: 'Failed to update monitor',
    transform: mapUptimeMonitorResponse,
  })
}

export async function deleteUptimeMonitor(
  id: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/uptime/monitors/${id}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete monitor',
  })
}

export async function pauseUptimeMonitor(id: number): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>(`/api/uptime/monitors/${id}/pause`, {
    method: 'POST',
    fallbackError: 'Failed to pause monitor',
    transform: mapUptimeMonitorResponse,
  })
}

export async function resumeUptimeMonitor(id: number): Promise<MutationResult<UptimeMonitor>> {
  return apiMutate<UptimeMonitor, RawUptimeMonitorResponse>(`/api/uptime/monitors/${id}/resume`, {
    method: 'POST',
    fallbackError: 'Failed to resume monitor',
    transform: mapUptimeMonitorResponse,
  })
}

export interface BulkUptimeMonitorsResult {
  count: number
}

export async function bulkUptimeMonitors(input: {
  monitorIds: number[]
  action: string
  tags?: string[]
}): Promise<MutationResult<BulkUptimeMonitorsResult>> {
  return apiMutate<BulkUptimeMonitorsResult>('/api/uptime/monitors/bulk', {
    method: 'POST',
    body: input,
    fallbackError: 'Failed bulk monitor action',
  })
}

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

export async function fetchUptimeTags(signal?: AbortSignal): Promise<string[]> {
  const res = await fetch('/api/uptime/tags', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime tags')
  }
  return (await res.json()) as string[]
}
