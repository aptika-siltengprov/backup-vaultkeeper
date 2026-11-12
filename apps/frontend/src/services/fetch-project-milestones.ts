import type { MilestoneWithCounts } from '@/types'

export async function fetchProjectMilestones(
  projectId: number,
  signal?: AbortSignal,
): Promise<MilestoneWithCounts[]> {
  const res = await fetch(`/api/projects/${projectId}/milestones`, { signal })
  if (!res.ok) throw new Error('Failed to fetch milestones')
  return (await res.json()) as MilestoneWithCounts[]
}
