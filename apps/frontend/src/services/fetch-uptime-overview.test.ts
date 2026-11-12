import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeOverview } from './fetch-uptime-overview'

describe('fetchUptimeOverview', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches and maps overview data successfully', async () => {
    const mockData = {
      fleet_counts: { total: 10, up: 8, degraded: 1, down: 1, unknown: 0, paused: 0 },
      fleet_uptime_pct: 98.5,
      project_summaries: [
        {
          id: 1,
          name: 'Project Alpha',
          slug: 'project-alpha',
          health_state: 'UP',
          total_monitors: 5,
        },
      ],
      active_incidents: [],
      recent_recoveries: [],
      ssl_warnings: [],
      latency_trends: [{ hour: '2026-11-12T00:00:00Z', avg_response_ms: 120 }],
      self_monitoring: {
        scheduler: {
          healthy: true,
          heartbeat_age_seconds: 5,
          last_heartbeat_at: '2026-11-12T12:00:00Z',
          last_execution_at: '2026-11-12T12:00:00Z',
        },
        worker: {
          healthy: true,
          heartbeat_age_seconds: 3,
          last_heartbeat_at: '2026-11-12T12:00:00Z',
          last_execution_at: '2026-11-12T12:00:00Z',
        },
        queue_depth: 0,
        max_queue_delay_seconds: 0,
        last_execution_timestamp: '2026-11-12T12:00:00Z',
      },
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockData),
    } as Response)

    const result = await fetchUptimeOverview()
    expect(result.fleetCounts.total).toBe(10)
    expect(result.fleetUptimePct).toBe(98.5)
    expect(result.selfMonitoring.scheduler.healthy).toBe(true)
    expect(result.selfMonitoring.worker.healthy).toBe(true)
  })

  it('throws error when response not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 500,
    } as Response)

    await expect(fetchUptimeOverview()).rejects.toThrow('Failed to fetch uptime overview')
  })
})
