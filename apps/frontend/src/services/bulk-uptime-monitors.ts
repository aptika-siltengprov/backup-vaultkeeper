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
    const body = await res.json()
    if (!res.ok) {
      return { success: false, error: body.error || 'Failed bulk monitor action' }
    }
    return { success: true, data: body }
  } catch (err) {
    return { success: false, error: (err as Error).message }
  }
}
