import type { TaskRecord } from '@/types'

export async function fetchProjectTasks(
  projectId: number,
  archived = false,
  signal?: AbortSignal,
): Promise<TaskRecord[]> {
  const query = archived ? '?archived=true' : ''
  const res = await fetch(`/api/projects/${projectId}/tasks${query}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch project tasks')
  return (await res.json()) as TaskRecord[]
}
