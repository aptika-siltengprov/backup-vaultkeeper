import { apiMutate } from '@/services/http-client'
import type { MutationResult } from '@/services/types'
import {
  mapScanResponse,
  mapSnapshotResponse,
  mapTargetResponse,
  type DependencyEcosystem,
  type DependencyScan,
  type DependencySnapshot,
  type DependencyTarget,
  type RawDependencyScanResponse,
  type RawDependencySnapshotResponse,
  type RawDependencyTargetResponse,
} from '../types/dependency-types'

export interface CreateDependencyTargetPayload {
  name: string
  ecosystem: DependencyEcosystem
  localPath: string
  subpath?: string | null
}

export interface UpdateDependencyTargetPayload {
  name?: string
  ecosystem?: DependencyEcosystem
  localPath?: string
  subpath?: string | null
}

export async function fetchDependencyTargets(
  projectId: number,
  signal?: AbortSignal,
): Promise<DependencyTarget[]> {
  const res = await fetch(`/api/dependencies/projects/${projectId}/targets`, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch dependency targets')
  }
  const raw = (await res.json()) as RawDependencyTargetResponse[]
  return raw.map(mapTargetResponse)
}

export async function fetchDependencySnapshot(
  targetId: number,
  signal?: AbortSignal,
): Promise<DependencySnapshot> {
  const res = await fetch(`/api/dependencies/targets/${targetId}/snapshot`, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch dependency snapshot')
  }
  const raw = (await res.json()) as RawDependencySnapshotResponse
  return mapSnapshotResponse(raw)
}

export async function createDependencyTarget(
  projectId: number,
  payload: CreateDependencyTargetPayload,
): Promise<MutationResult<DependencyTarget>> {
  return apiMutate<DependencyTarget, RawDependencyTargetResponse>(
    `/api/dependencies/projects/${projectId}/targets`,
    {
      method: 'POST',
      body: {
        name: payload.name,
        source_type: 'local',
        ecosystem: payload.ecosystem,
        local_path: payload.localPath,
        subpath: payload.subpath?.trim() || null,
        schedule: 'manual',
      },
      fallbackError: 'Failed to create dependency target',
      transform: mapTargetResponse,
    },
  )
}

export async function updateDependencyTarget(
  targetId: number,
  payload: UpdateDependencyTargetPayload,
): Promise<MutationResult<DependencyTarget>> {
  const body: Record<string, unknown> = {}
  if (payload.name !== undefined) body.name = payload.name
  if (payload.ecosystem !== undefined) body.ecosystem = payload.ecosystem
  if (payload.localPath !== undefined) body.local_path = payload.localPath
  if (payload.subpath !== undefined) body.subpath = payload.subpath?.trim() || null

  return apiMutate<DependencyTarget, RawDependencyTargetResponse>(
    `/api/dependencies/targets/${targetId}`,
    {
      method: 'PUT',
      body,
      fallbackError: 'Failed to update dependency target',
      transform: mapTargetResponse,
    },
  )
}

export async function deleteDependencyTarget(
  targetId: number,
): Promise<MutationResult<{ message: string }>> {
  return apiMutate<{ message: string }>(`/api/dependencies/targets/${targetId}`, {
    method: 'DELETE',
    fallbackError: 'Failed to delete dependency target',
  })
}

export async function triggerDependencyScan(
  targetId: number,
): Promise<MutationResult<DependencyScan>> {
  return apiMutate<DependencyScan, RawDependencyScanResponse>(
    `/api/dependencies/targets/${targetId}/scan`,
    {
      method: 'POST',
      fallbackError: 'Failed to run dependency scan',
      transform: mapScanResponse,
    },
  )
}
