import type { ProjectDetails } from '@/types'

export async function fetchProject(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectDetails> {
  const res = await fetch(`/api/projects/${projectId}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch project')
  return (await res.json()) as ProjectDetails
}
