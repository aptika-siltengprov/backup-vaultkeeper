import type { Project, ProjectDetails } from '@/types'

export async function fetchProjects(
  includeArchived = false,
  signal?: AbortSignal,
): Promise<Project[]> {
  const query = includeArchived ? '?includeArchived=true' : ''
  const res = await fetch(`/api/projects${query}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch projects')
  return (await res.json()) as Project[]
}

export async function fetchProject(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectDetails> {
  const res = await fetch(`/api/projects/${projectId}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch project')
  return (await res.json()) as ProjectDetails
}
