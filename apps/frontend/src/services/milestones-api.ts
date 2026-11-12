import type { MilestoneResult } from '@/services/types'
import type { CreateMilestoneInput, MilestoneRecord, MilestoneWithCounts } from '@/types'

export async function fetchProjectMilestones(
  projectId: number,
  signal?: AbortSignal,
): Promise<MilestoneWithCounts[]> {
  const res = await fetch(`/api/projects/${projectId}/milestones`, { signal })
  if (!res.ok) throw new Error('Failed to fetch milestones')
  return (await res.json()) as MilestoneWithCounts[]
}

export async function createMilestone(
  projectId: number,
  input: CreateMilestoneInput,
  signal?: AbortSignal,
): Promise<MilestoneResult> {
  try {
    const res = await fetch(`/api/projects/${projectId}/milestones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })
    const data = await res.json()
    if (!res.ok) {
      const err = data as { message?: string; fieldErrors?: Record<string, string[]> }
      return {
        success: false,
        error: err.message || 'Failed to create milestone',
        fieldErrors: err.fieldErrors,
      }
    }
    return { success: true, data: data as MilestoneRecord }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
