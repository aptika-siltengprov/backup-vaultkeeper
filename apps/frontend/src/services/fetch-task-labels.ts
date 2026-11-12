import type { TaskLabelRecord } from '@/types'

export async function fetchTaskLabels(signal?: AbortSignal): Promise<TaskLabelRecord[]> {
  const res = await fetch('/api/task-labels', { signal })
  if (!res.ok) throw new Error('Failed to fetch task labels')
  return (await res.json()) as TaskLabelRecord[]
}
