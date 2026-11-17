import { apiFetch } from '@/lib/http-client'
import type { ProjectHubSummaryItem } from '../types/project-hub'

interface SummariesResponse {
  projects: ProjectHubSummaryItem[]
}

export async function fetchProjectHubSummaries(
  signal?: AbortSignal,
): Promise<ProjectHubSummaryItem[]> {
  const data = await apiFetch<SummariesResponse>('/project-hub/summaries', { signal })
  return data.projects
}

export async function pinProject(projectId: number): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/project-hub/pins/${projectId}`, {
    method: 'PUT',
  })
}

export async function unpinProject(projectId: number): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/project-hub/pins/${projectId}`, {
    method: 'DELETE',
  })
}
