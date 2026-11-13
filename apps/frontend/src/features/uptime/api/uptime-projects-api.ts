import type {
  RawUptimeProjectResponse,
  RawUptimeServiceResponse,
  UptimeProject,
  UptimeService,
} from '../types/index.js'
import { mapUptimeProjectResponse, mapUptimeServiceResponse } from '../types/index.js'
import type { MutationResult } from '@/services/types'
import { apiMutate } from '@/services/http-client'

export async function fetchUptimeProjects(signal?: AbortSignal): Promise<UptimeProject[]> {
  const res = await fetch('/api/uptime/projects', { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime projects')
  }
  const raw = (await res.json()) as RawUptimeProjectResponse[]
  return raw.map(mapUptimeProjectResponse)
}

export async function fetchUptimeProject(id: number, signal?: AbortSignal): Promise<UptimeProject> {
  const res = await fetch(`/api/uptime/projects/${id}`, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch uptime project')
  }
  const raw = (await res.json()) as RawUptimeProjectResponse
  return mapUptimeProjectResponse(raw)
}

export async function createUptimeProject(input: {
  name: string
  slug: string
  description?: string | null
}): Promise<MutationResult<UptimeProject>> {
  return apiMutate<UptimeProject, RawUptimeProjectResponse>('/api/uptime/projects', {
    method: 'POST',
    body: input,
    fallbackError: 'Failed to create project',
    transform: mapUptimeProjectResponse,
  })
}

export async function updateUptimeProject(
  id: number,
  input: { name: string; slug: string; description?: string | null },
): Promise<MutationResult<UptimeProject>> {
  return apiMutate<UptimeProject, RawUptimeProjectResponse>(`/api/uptime/projects/${id}`, {
    method: 'PUT',
    body: input,
    fallbackError: 'Failed to update project',
    transform: mapUptimeProjectResponse,
  })
}

export async function deleteUptimeProject(
  id: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/uptime/projects/${id}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete project',
  })
}

export async function createUptimeService(
  projectId: number,
  input: { name: string; slug?: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  return apiMutate<UptimeService, RawUptimeServiceResponse>(
    `/api/uptime/projects/${projectId}/services`,
    {
      method: 'POST',
      body: input,
      fallbackError: 'Failed to create service',
      transform: mapUptimeServiceResponse,
    },
  )
}

export async function updateUptimeService(
  serviceId: number,
  input: { name?: string; slug?: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  return apiMutate<UptimeService, RawUptimeServiceResponse>(`/api/uptime/services/${serviceId}`, {
    method: 'PUT',
    body: input,
    fallbackError: 'Failed to update service',
    transform: mapUptimeServiceResponse,
  })
}

export async function deleteUptimeService(
  serviceId: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/uptime/services/${serviceId}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete service',
  })
}
