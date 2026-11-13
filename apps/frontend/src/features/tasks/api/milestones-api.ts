import type {
  CreateMilestoneInput,
  MilestoneRecord,
  MilestoneWithCounts,
  UpdateMilestoneInput,
} from '../types/milestone'
import type { ActionResult, VoidResult } from '@/lib/api-types'
import { toServiceError } from '@/lib/service-error'

export type MilestoneResult = ActionResult<MilestoneRecord>

export type UpdateMilestoneResult =
  | { success: true; data: MilestoneRecord }
  | {
      success: false
      error: string
      fieldErrors?: Record<string, string[]>
      unfinishedTaskCount?: number
    }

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
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: err.message || 'Failed to create milestone',
        fieldErrors: err.fieldErrors,
      }
    }
    const data = await res.json()
    return { success: true, data: data as MilestoneRecord }
  } catch (err: unknown) {
    return toServiceError(err)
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
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        message?: string
        fieldErrors?: Record<string, string[]>
        unfinishedTaskCount?: number
      }
      return {
        success: false,
        error: data.message || 'Failed to update milestone',
        fieldErrors: data.fieldErrors,
        ...(typeof data.unfinishedTaskCount === 'number'
          ? { unfinishedTaskCount: data.unfinishedTaskCount }
          : {}),
      }
    }
    const data = await res.json()
    return { success: true, data: data as MilestoneRecord }
  } catch (err: unknown) {
    return toServiceError(err)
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
    return toServiceError(err)
  }
}
