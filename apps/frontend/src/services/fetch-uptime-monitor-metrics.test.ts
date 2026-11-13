import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeMonitorMetrics } from './fetch-uptime-monitor-metrics'

describe('fetchUptimeMonitorMetrics', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches and maps monitor metrics with default parameters', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          monitor_id: 10,
          availability: {
            uptime_24h: 99.9,
            uptime_7d: 99.5,
            uptime_30d: 99.0,
            uptime_1y: 98.0,
          },
          latency: {
            current: 45,
            avg: 52,
            min: 20,
            max: 300,
            p95: 110,
          },
          raw_checks: [
            {
              id: 1,
              monitor_id: 10,
              state: 'UP',
              status_code: 200,
              response_time_ms: 45,
              dns_time_ms: 5,
              tcp_time_ms: 10,
              tls_time_ms: 15,
              ttfb_ms: 15,
              response_size_bytes: 512,
              assertions_result: [{ type: 'status_code', passed: true }],
              error_message: null,
              checked_at: '2026-11-12T10:00:00.000Z',
            },
          ],
          hourly_rollups: [],
        }),
    } as Response)

    const metrics = await fetchUptimeMonitorMetrics(10)
    expect(fetchSpy).toHaveBeenCalledWith('/api/uptime/monitors/10/metrics', { signal: undefined })
    expect(metrics.monitorId).toBe(10)
    expect(metrics.availability.uptime24h).toBe(99.9)
    expect(metrics.latency.p95).toBe(110)
    expect(metrics.rawChecks).toHaveLength(1)
    expect(metrics.rawChecks[0].dnsTimeMs).toBe(5)
  })

  it('passes rawWindow and hourlyWindow query params when provided', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          monitor_id: 10,
          availability: { uptime_24h: 100, uptime_7d: null, uptime_30d: null, uptime_1y: null },
          latency: { current: null, avg: null, min: null, max: null, p95: null },
          raw_checks: [],
          hourly_rollups: [],
        }),
    } as Response)

    await fetchUptimeMonitorMetrics(10, { rawWindow: '7d', hourlyWindow: '90d' })
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/uptime/monitors/10/metrics?raw_window=7d&hourly_window=90d',
      { signal: undefined },
    )
  })

  it('throws an error when response is not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 404,
    } as Response)

    await expect(fetchUptimeMonitorMetrics(999)).rejects.toThrow(
      'Failed to fetch monitor metrics for monitor 999',
    )
  })
})
