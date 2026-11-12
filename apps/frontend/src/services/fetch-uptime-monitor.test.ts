import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeMonitor } from './fetch-uptime-monitor'

describe('fetchUptimeMonitor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches single monitor by id', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 5,
          project_id: 1,
          name: 'Monitor 5',
          type: 'http',
          target_host: 'example.com',
          state: 'UP',
          interval_seconds: 60,
          timeout_seconds: 5,
          consecutive_failures: 0,
          is_paused: 0,
          is_critical: 0,
          tags: [],
          created_at: '2026-11-12T00:00:00Z',
          updated_at: '2026-11-12T00:00:00Z',
        }),
    } as Response)

    const monitor = await fetchUptimeMonitor(5)
    expect(monitor.id).toBe(5)
    expect(monitor.name).toBe('Monitor 5')
  })

  it('throws when not found or error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 404,
    } as Response)

    await expect(fetchUptimeMonitor(999)).rejects.toThrow('Failed to fetch uptime monitor')
  })
})
