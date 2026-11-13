import type { UpdateMilestoneResult } from '@/services/types'
import { toServiceError } from '@/services/service-error'
import type { MilestoneRecord, UpdateMilestoneInput } from '@/types'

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
