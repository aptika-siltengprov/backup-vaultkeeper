import type { RawUptimeProjectResponse, UptimeProject } from '@/types/uptime'
import { mapUptimeProjectResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function updateUptimeProject(
  id: number,
  input: { name: string; slug: string; description?: string | null },
): Promise<MutationResult<UptimeProject>> {
  try {
    const res = await fetch(`/api/uptime/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        message?: string
        error?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: body.message || body.error || 'Failed to update project',
        fieldErrors: body.fieldErrors,
      }
    }
    const body = await res.json()
    return { success: true, data: mapUptimeProjectResponse(body as RawUptimeProjectResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
