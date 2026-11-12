import type { TaskDetailRecord } from '@/types'

export async function fetchTask(
  taskIdOrKey: string | number,
  signal?: AbortSignal,
): Promise<TaskDetailRecord> {
  const res = await fetch(`/api/tasks/${encodeURIComponent(String(taskIdOrKey))}`, { signal })
  if (!res.ok) throw new Error('Failed to fetch task')
  return (await res.json()) as TaskDetailRecord
}
