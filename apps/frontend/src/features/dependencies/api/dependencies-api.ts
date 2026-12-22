import { apiMutate } from '@/services/http-client'
import type { MutationResult } from '@/services/types'
import {
  mapGlobalDependenciesOverviewResponse,
  mapScanResponse,
  mapSnapshotResponse,
  mapTargetResponse,
  type DependencyEcosystem,
  type DependencyScan,
  type DependencySchedule,
  type DependencySnapshot,
  type DependencySourceType,
  type DependencyTarget,
  type GlobalDependenciesFilter,
  type GlobalDependenciesOverview,
  type RawDependencyScanResponse,
  type RawDependencySnapshotResponse,
  type RawDependencyTargetResponse,
  type RawGlobalDependenciesOverviewResponse,
} from '../types/dependency-types'

export interface CreateDependencyTargetPayload {
  name: string
  sourceType?: DependencySourceType
  ecosystem: DependencyEcosystem
  schedule?: DependencySchedule
  repoUrl?: string | null
  branch?: string | null
  gitCredentialId?: number | null
  localPath?: string | null
  subpath?: string | null
}

export interface UpdateDependencyTargetPayload {
  name?: string
  sourceType?: DependencySourceType
  ecosystem?: DependencyEcosystem
  schedule?: DependencySchedule
  repoUrl?: string | null
  branch?: string | null
  gitCredentialId?: number | null
  localPath?: string | null
  subpath?: string | null
}

export async function fetchGlobalDependenciesOverview(
  filter: GlobalDependenciesFilter = {},
  signal?: AbortSignal,
): Promise<GlobalDependenciesOverview> {
  const params = new URLSearchParams()
  if (filter.ecosystem) params.set('ecosystem', filter.ecosystem)
  if (filter.projectId) params.set('projectId', String(filter.projectId))
  if (filter.severity) params.set('severity', filter.severity)
  if (filter.search?.trim()) params.set('search', filter.search.trim())

  const qs = params.toString()
  const res = await fetch(`/api/dependencies/overview${qs ? `?${qs}` : ''}`, { signal })
  if (!res.ok) {
    throw new Error('Failed to fetch global dependencies overview')
  }
  const raw = (await res.json()) as RawGlobalDependenciesOverviewResponse
  return mapGlobalDependenciesOverviewResponse(raw)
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

function buildTargetRequestBody(
  payload: CreateDependencyTargetPayload | UpdateDependencyTargetPayload,
  { isCreate }: { isCreate: boolean },
): Record<string, unknown> {
  const body: Record<string, unknown> = {}

  if (payload.name !== undefined) body.name = payload.name
  if (payload.ecosystem !== undefined) body.ecosystem = payload.ecosystem
  if (isCreate) {
    body.schedule = payload.schedule ?? 'daily'
    body.subpath = payload.subpath?.trim() || null
  } else {
    if (payload.schedule !== undefined) body.schedule = payload.schedule
    if (payload.subpath !== undefined) body.subpath = payload.subpath?.trim() || null
  }

  const effectiveSourceType = isCreate ? (payload.sourceType ?? 'local') : payload.sourceType

  if (effectiveSourceType !== undefined) {
    body.source_type = effectiveSourceType
    if (effectiveSourceType === 'git') {
      body.repo_url = payload.repoUrl?.trim() || null
      body.branch = payload.branch?.trim() || null
      body.git_credential_id = payload.gitCredentialId ?? null
      body.local_path = null
    } else {
      body.repo_url = null
      body.branch = null
      body.git_credential_id = null
      body.local_path = payload.localPath?.trim() || null
    }
  } else {
    if (payload.repoUrl !== undefined) body.repo_url = payload.repoUrl?.trim() || null
    if (payload.branch !== undefined) body.branch = payload.branch?.trim() || null
    if (payload.gitCredentialId !== undefined) body.git_credential_id = payload.gitCredentialId
    if (payload.localPath !== undefined) body.local_path = payload.localPath?.trim() || null
  }

  return body
}

export async function createDependencyTarget(
  projectId: number,
  payload: CreateDependencyTargetPayload,
): Promise<MutationResult<DependencyTarget>> {
  return apiMutate<DependencyTarget, RawDependencyTargetResponse>(
    `/api/dependencies/projects/${projectId}/targets`,
    {
      method: 'POST',
      body: buildTargetRequestBody(payload, { isCreate: true }),
      fallbackError: 'Failed to create dependency target',
      transform: mapTargetResponse,
    },
  )
}

export async function updateDependencyTarget(
  targetId: number,
  payload: UpdateDependencyTargetPayload,
): Promise<MutationResult<DependencyTarget>> {
  return apiMutate<DependencyTarget, RawDependencyTargetResponse>(
    `/api/dependencies/targets/${targetId}`,
    {
      method: 'PUT',
      body: buildTargetRequestBody(payload, { isCreate: false }),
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
