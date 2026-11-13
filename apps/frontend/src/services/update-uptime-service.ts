import type { RawUptimeServiceResponse, UptimeService } from '@/types/uptime'
import { mapUptimeServiceResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export async function updateUptimeService(
  serviceId: number,
  input: { name?: string; slug?: string; description?: string | null },
): Promise<MutationResult<UptimeService>> {
  try {
    const res = await fetch(`/api/uptime/services/${serviceId}`, {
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
        error: body.message || body.error || 'Failed to update service',
        fieldErrors: body.fieldErrors,
      }
    }
    const body = await res.json()
    return { success: true, data: mapUptimeServiceResponse(body as RawUptimeServiceResponse) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
