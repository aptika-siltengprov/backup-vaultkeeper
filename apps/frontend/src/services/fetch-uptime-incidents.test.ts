import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeIncidents } from './fetch-uptime-incidents'

describe('fetchUptimeIncidents', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches incidents with query params', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve([
          {
            id: 1,
            monitor_id: 1,
            cause: 'HTTP 500',
            status: 'OPEN',
            started_at: 1000,
            acknowledged_at: null,
            resolved_at: null,
            timeline: [],
          },
        ]),
    } as Response)

    const incidents = await fetchUptimeIncidents({ status: 'OPEN', monitorId: 1 })
    expect(incidents).toHaveLength(1)
    expect(incidents[0].cause).toBe('HTTP 500')
    expect(fetchSpy).toHaveBeenCalledWith('/api/uptime/incidents?status=OPEN&monitorId=1', {
      signal: undefined,
    })
  })

  it('throws on non-ok response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 500,
    } as Response)

    await expect(fetchUptimeIncidents()).rejects.toThrow('Failed to fetch uptime incidents')
  })
})
