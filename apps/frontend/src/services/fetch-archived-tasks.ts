import type { TaskWithProjectRecord } from '@/types'

export async function fetchArchivedTasks(
  projectId?: number,
  signal?: AbortSignal,
): Promise<TaskWithProjectRecord[]> {
  const query = projectId !== undefined ? `?projectId=${projectId}` : ''
  const res = await fetch(`/api/tasks/archived${query}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch archived tasks')
  return (await res.json()) as TaskWithProjectRecord[]
}
