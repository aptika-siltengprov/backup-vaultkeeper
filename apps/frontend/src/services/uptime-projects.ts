import type {
  RawUptimeProjectResponse,
  RawUptimeServiceResponse,
  UptimeProject,
  UptimeService,
} from '@/types/uptime'
import { mapUptimeProjectResponse, mapUptimeServiceResponse } from '@/types/uptime'

export interface MutationResult<T> {
  success: boolean
  data?: T
  error?: string
  fieldErrors?: Record<string, string[]>
}

export async function fetchUptimeProjects(signal?: AbortSignal): Promise<UptimeProject[]> {
  const res = await fetch('/api/uptime/projects', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime projects')
  }
  const raw = (await res.json()) as RawUptimeProjectResponse[]
  return raw.map(mapUptimeProjectResponse)
}

export async function createUptimeProject(input: {
  name: string
  slug: string
  description?: string | null
}): Promise<MutationResult<UptimeProject>> {
  try {
    const res = await fetch('/api/uptime/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to create project',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeProjectResponse(body as RawUptimeProjectResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function updateUptimeProject(
  id: number,
  input: { name: string; slug: string; description?: string | null },
): Promise<MutationResult<UptimeProject>> {
  try {
    const res = await fetch(`/api/uptime/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to update project',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeProjectResponse(body as RawUptimeProjectResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function deleteUptimeProject(
  id: number,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/projects/${id}`, {
      method: 'DELETE',
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to delete project' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function createUptimeService(
  projectId: number,
  input: { name: string; slug: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  try {
    const res = await fetch(`/api/uptime/projects/${projectId}/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to create service',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeServiceResponse(body as RawUptimeServiceResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function updateUptimeService(
  serviceId: number,
  input: { name: string; slug: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  try {
    const res = await fetch(`/api/uptime/services/${serviceId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to update service',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeServiceResponse(body as RawUptimeServiceResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}

export async function deleteUptimeService(
  serviceId: number,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/services/${serviceId}`, {
      method: 'DELETE',
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to delete service' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
