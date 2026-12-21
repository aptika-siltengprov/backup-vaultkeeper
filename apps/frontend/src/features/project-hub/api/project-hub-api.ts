import { apiFetch } from '@/lib/http-client'
import {
  mapDependenciesProjectSummary,
  type ProjectHubSummaryItem,
  type RawProjectHubSummaryItem,
} from '../types/project-hub'

interface SummariesResponse {
  projects: RawProjectHubSummaryItem[]
}

export async function fetchProjectHubSummaries(
  signal?: AbortSignal,
): Promise<ProjectHubSummaryItem[]> {
  const data = await apiFetch<SummariesResponse>('/api/project-hub/summaries', { signal })
  return data.projects.map((project) => ({
    ...project,
    dependencies: mapDependenciesProjectSummary(project.dependencies),
  }))
}

export type ProjectHubMutationResult<T = void> =
  { success: true; data: T } | { success: false; error: string }

export async function pinProject(projectId: number): Promise<ProjectHubMutationResult> {
  try {
    await apiFetch<{ ok: boolean }>(`/api/project-hub/pins/${projectId}`, {
      method: 'PUT',
    })
    return { success: true, data: undefined }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to pin project',
    }
  }
}

export async function unpinProject(projectId: number): Promise<ProjectHubMutationResult> {
  try {
    await apiFetch<{ ok: boolean }>(`/api/project-hub/pins/${projectId}`, {
      method: 'DELETE',
    })
    return { success: true, data: undefined }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to unpin project',
    }
  }
}
