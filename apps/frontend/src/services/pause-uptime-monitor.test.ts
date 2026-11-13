import { describe, it, expect, vi, beforeEach } from 'vitest'
import { pauseUptimeMonitor } from './pause-uptime-monitor'

describe('pauseUptimeMonitor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('pauses monitor successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          project_id: 1,
          name: 'Mon 1',
          type: 'http',
          target: 'https://test.com',
          state: 'PAUSED',
          interval_seconds: 60,
          timeout_seconds: 5,
          consecutive_failures: 0,
          is_paused: 1,
          is_critical: 0,
          target_host: 'example.com',
          tags: [],
          created_at: '2026-11-12T00:00:00Z',
          updated_at: '2026-11-12T00:00:00Z',
        }),
    } as Response)

    const res = await pauseUptimeMonitor(1)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.state).toBe('PAUSED')
      expect(res.data.isPaused).toBe(true)
    }
  })

  it('returns failure when pause fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Cannot pause monitor' }),
    } as Response)

    const res = await pauseUptimeMonitor(1)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Cannot pause monitor')
    }
  })
})
