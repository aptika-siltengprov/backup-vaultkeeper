import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resolveUptimeIncident } from './resolve-uptime-incident'

describe('resolveUptimeIncident', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('resolves incident successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          monitor_id: 1,
          cause: 'Manual Outage',
          status: 'RESOLVED',
          started_at: 1000,
          acknowledged_at: null,
          resolved_at: 2000,
          timeline: [],
        }),
    } as Response)

    const res = await resolveUptimeIncident(1)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.status).toBe('RESOLVED')
      expect(res.data.resolvedAt).toBe(2000)
    }
  })

  it('returns failure when resolve fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Incident not found' }),
    } as Response)

    const res = await resolveUptimeIncident(999)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Incident not found')
    }
  })
})
