import type { RawUptimeServiceResponse, UptimeService } from '@/types/uptime'
import { mapUptimeServiceResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function createUptimeService(
  projectId: number,
  input: { name: string; slug?: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  try {
    const res = await fetch(`/api/uptime/projects/${projectId}/services`, {
      method: 'POST',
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
        error: body.message || body.error || 'Failed to create service',
        fieldErrors: body.fieldErrors,
      }
    }
    const body = await res.json()
    return { success: true, data: mapUptimeServiceResponse(body as RawUptimeServiceResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
