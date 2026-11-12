import type { RawUptimeMonitorResponse, UptimeMonitor } from '@/types/uptime'
import { mapUptimeMonitorResponse } from '@/types/uptime'
import type { MutationResult } from './uptime-projects'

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
  input: Record<string, unknown>,
): Promise<MutationResult<UptimeMonitor>> {
  try {
    const res = await fetch('/api/uptime/monitors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to create monitor',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeMonitorResponse(body as RawUptimeMonitorResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function updateUptimeMonitor(
  id: number,
  input: Record<string, unknown>,
): Promise<MutationResult<UptimeMonitor>> {
  try {
    const res = await fetch(`/api/uptime/monitors/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to update monitor',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeMonitorResponse(body as RawUptimeMonitorResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function deleteUptimeMonitor(
  id: number,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/monitors/${id}`, {
      method: 'DELETE',
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to delete monitor' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function pauseUptimeMonitor(id: number): Promise<MutationResult<UptimeMonitor>> {
  try {
    const res = await fetch(`/api/uptime/monitors/${id}/pause`, {
      method: 'POST',
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to pause monitor' }
    }
    return { success: true, data: mapUptimeMonitorResponse(body as RawUptimeMonitorResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function resumeUptimeMonitor(id: number): Promise<MutationResult<UptimeMonitor>> {
  try {
    const res = await fetch(`/api/uptime/monitors/${id}/resume`, {
      method: 'POST',
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to resume monitor' }
    }
    return { success: true, data: mapUptimeMonitorResponse(body as RawUptimeMonitorResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function bulkUptimeMonitors(input: {
  monitorIds: number[]
  action: string
  tags?: string[]
}): Promise<MutationResult<{ affected: number }>> {
  try {
    const res = await fetch('/api/uptime/monitors/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed bulk monitor action' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
