import type { MutationResult } from '@/services/types'

export async function bulkUptimeMonitors(input: {
  monitorIds: number[]
  action: string
  tags?: string[]
}): Promise<MutationResult<{ affected: number }>> {
  try {
    const res = await fetch('/api/uptime/monitors/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        message?: string
        error?: string
      }
      return { success: false, error: body.message || body.error || 'Failed bulk monitor action' }
    }
    const body = await res.json()
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
