import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeMonitors } from './fetch-uptime-monitors'

describe('fetchUptimeMonitors', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches monitors with query parameters', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve([
          {
            id: 1,
            project_id: 1,
            service_id: 1,
            name: 'API',
            type: 'http',
            target_host: 'example.com',
            state: 'UP',
            interval_seconds: 60,
            timeout_seconds: 5,
            consecutive_failures: 0,
            is_paused: 0,
            is_critical: 0,
            tags: ['api'],
            environment: 'prod',
            last_check_at: '2026-11-12T00:00:00Z',
            uptime_24h: 100,
            uptime_7d: 100,
            uptime_30d: 99.9,
            created_at: '2026-11-12T00:00:00Z',
            updated_at: '2026-11-12T00:00:00Z',
          },
        ]),
    } as Response)

    const monitors = await fetchUptimeMonitors({ state: 'UP', search: 'api' })
    expect(monitors).toHaveLength(1)
    expect(monitors[0].name).toBe('API')
    expect(fetchSpy).toHaveBeenCalledWith('/api/uptime/monitors?search=api&state=UP', {
      signal: undefined,
    })
  })

  it('throws on non-ok response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 500,
    } as Response)

    await expect(fetchUptimeMonitors()).rejects.toThrow('Failed to fetch uptime monitors')
  })
})
