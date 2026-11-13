import type { Incident, RawIncident } from '@/types/uptime'
import { mapUptimeIncidentResponse } from '@/types/uptime'
import type { MutationResult } from '@/services/types'

export interface CreateIncidentInput {
  monitorId: number
  title?: string
  cause?: string
  severity?: 'down' | 'degraded'
  message?: string
}

export async function createUptimeIncident(
  input: CreateIncidentInput,
): Promise<MutationResult<Incident>> {
  try {
    const res = await fetch('/api/uptime/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        monitorId: input.monitorId,
        title: input.title || input.cause || 'Manual Incident',
        severity: input.severity || 'down',
        ...(input.message ? { message: input.message } : {}),
      }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        message?: string
        error?: string
        fieldErrors?: Record<string, string[]>
      }
      return {
        success: false,
        error: body.message || body.error || 'Failed to create incident',
        fieldErrors: body.fieldErrors,
      }
    }
    const body = await res.json()
    return { success: true, data: mapUptimeIncidentResponse(body as RawIncident) }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
