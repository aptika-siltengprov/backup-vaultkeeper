import type { MilestoneResult, UpdateMilestoneResult, VoidResult } from '@/services/types'
import type {
  CreateMilestoneInput,
  MilestoneRecord,
  MilestoneWithCounts,
  UpdateMilestoneInput,
} from '@/types'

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

export async function updateMilestone(
  milestoneId: number,
  input: UpdateMilestoneInput,
  signal?: AbortSignal,
): Promise<UpdateMilestoneResult> {
  try {
    const res = await fetch(`/api/milestones/${milestoneId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal,
    })
    const data = (await res.json()) as {
      message?: string
      fieldErrors?: Record<string, string[]>
      unfinishedTaskCount?: number
    }
    if (!res.ok) {
      return {
        success: false,
        error: data.message || 'Failed to update milestone',
        fieldErrors: data.fieldErrors,
        ...(typeof data.unfinishedTaskCount === 'number'
          ? { unfinishedTaskCount: data.unfinishedTaskCount }
          : {}),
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

export async function deleteMilestone(
  milestoneId: number,
  signal?: AbortSignal,
): Promise<VoidResult> {
  try {
    const res = await fetch(`/api/milestones/${milestoneId}`, {
      method: 'DELETE',
      signal,
    })
    if (!res.ok) {
      let message = 'Failed to delete milestone'
      try {
        const data = (await res.json()) as { message?: string }
        if (data.message) message = data.message
      } catch {
        // Ignore non-JSON error body
      }
      return { success: false, error: message }
    }
    return { success: true }
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { success: false, error: 'Request was cancelled' }
    }
    return { success: false, error: err instanceof Error ? err.message : 'An error occurred' }
  }
}
