import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeOverview } from './uptime-overview'

describe('fetchUptimeOverview', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('sends GET to /api/uptime/overview and returns mapped UptimeOverview', async () => {
    const mockRaw = {
      fleet_counts: { up: 5, degraded: 1, down: 0, unknown: 0, paused: 1, total: 7 },
      fleet_uptime_pct: 99.9,
      project_summaries: [{ id: 1, name: 'P1', slug: 'p1', health_state: 'UP', total_monitors: 5 }],
      active_incidents: [],
      recent_recoveries: [],
      ssl_warnings: [],
      response_time_trends: [],
      self_monitoring: {
        scheduler: {
          healthy: true,
          heartbeat_age_seconds: 5,
          last_heartbeat_at: 'now',
          last_execution_at: 'now',
        },
        worker: {
          healthy: true,
          heartbeat_age_seconds: 3,
          last_heartbeat_at: 'now',
          last_execution_at: 'now',
        },
        queue_depth: 0,
        max_queue_delay_seconds: 0,
        last_execution_timestamp: 'now',
      },
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockRaw),
    } as Response)

    const result = await fetchUptimeOverview()

    expect(globalThis.fetch).toHaveBeenCalledWith('/api/uptime/overview', expect.any(Object))
    expect(result.fleetCounts.total).toBe(7)
    expect(result.projectSummaries[0].healthState).toBe('UP')
    expect(result.selfMonitoring.scheduler.healthy).toBe(true)
  })

  it('throws error when request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
    } as Response)

    await expect(fetchUptimeOverview()).rejects.toThrow('Failed to fetch uptime overview')
  })
})
