import type { MutationResult } from '@/services/types'

export async function addUptimeIncidentNote(
  incidentId: number,
  note: string,
): Promise<MutationResult<{ message: string }>> {
  try {
    const res = await fetch(`/api/uptime/incidents/${incidentId}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: note, note }),
    })
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed to add note' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
