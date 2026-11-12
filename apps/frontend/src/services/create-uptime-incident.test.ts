import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createUptimeIncident } from './create-uptime-incident'

describe('createUptimeIncident', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('creates incident successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          monitor_id: 1,
          cause: 'Manual Outage',
          status: 'OPEN',
          started_at: 1000,
          acknowledged_at: null,
          resolved_at: null,
          timeline: [],
        }),
    } as Response)

    const res = await createUptimeIncident({ monitorId: 1, cause: 'Manual Outage' })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.id).toBe(1)
      expect(res.data.cause).toBe('Manual Outage')
    }
  })

  it('returns failure when creation fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Monitor not found' }),
    } as Response)

    const res = await createUptimeIncident({ monitorId: 999, cause: 'Outage' })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Monitor not found')
    }
  })
})
