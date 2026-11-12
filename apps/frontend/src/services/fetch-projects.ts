import type { Project } from '@/types'

export async function fetchProjects(
  includeArchived = false,
  signal?: AbortSignal,
): Promise<Project[]> {
  const query = includeArchived ? '?includeArchived=true' : ''
  const res = await fetch(`/api/projects${query}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch projects')
  return (await res.json()) as Project[]
}
