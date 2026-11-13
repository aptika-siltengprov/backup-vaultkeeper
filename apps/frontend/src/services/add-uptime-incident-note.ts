import type { MutationResult } from '@/services/types'

export async function addUptimeIncidentNote(
  incidentId: number,
  note: string,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/incidents/${incidentId}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: note }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        message?: string
        error?: string
      }
      return { success: false, error: body.message || body.error || 'Failed to add note' }
    }
    const body = await res.json()
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
