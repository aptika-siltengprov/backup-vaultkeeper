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
    const body = await res.json()
    if (!res.ok) {
      return {
        success: false,
        error: body.error || 'Failed to create service',
        fieldErrors: body.fieldErrors,
      }
    }
    return { success: true, data: mapUptimeServiceResponse(body as RawUptimeServiceResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
