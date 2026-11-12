import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateUptimeMonitor } from './update-uptime-monitor'

describe('updateUptimeMonitor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('updates monitor successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          project_id: 1,
          name: 'Updated Mon',
          type: 'http',
          target_host: 'example.com',
          state: 'UP',
          interval_seconds: 120,
          timeout_seconds: 5,
          consecutive_failures: 0,
          is_paused: 0,
          is_critical: 0,
          tags: [],
          created_at: '2026-11-12T00:00:00Z',
          updated_at: '2026-11-12T00:00:00Z',
        }),
    } as Response)

    const res = await updateUptimeMonitor(1, { intervalSeconds: 120 })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.intervalSeconds).toBe(120)
    }
  })

  it('returns failure when response not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Monitor not found' }),
    } as Response)

    const res = await updateUptimeMonitor(999, {})
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Monitor not found')
    }
  })
})
