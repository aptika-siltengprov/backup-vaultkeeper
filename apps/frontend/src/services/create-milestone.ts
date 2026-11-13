import type { MilestoneResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { CreateMilestoneInput, MilestoneRecord } from '@/types'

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
