import { describe, it, expect } from 'vitest'
import {
  mapUptimeMonitorResponse,
  mapMonitorMetricsResponse,
  type RawUptimeMonitorResponse,
  type RawMonitorMetricsResponse,
} from './monitor.js'

describe('monitor type mappers', () => {
  it('maps monitor response', () => {
    const rawMonitor = {
      id: 5,
      service_id: 10,
      name: 'API Ping',
      type: 'http' as const,
      state: 'UP' as const,
      interval_seconds: 60,
      timeout_seconds: 10,
      consecutive_failures: 0,
      is_paused: 0,
      is_critical: 1,
      target_url: 'https://api.example.com/health',
      target_host: null,
      target_port: null,
      http_method: 'GET',
      http_path: '/health',
      request_body: null,
      request_headers: null,
      auth_config: null,
      expected_status_code: 200,
      response_body_pattern: 'ok',
      assertions: [{ type: 'status_code', comparison: 'equals', expected: '200' }],
      ssl_days_remaining: 30,
      ssl_expires_at: '2026-12-12T00:00:00.000Z',
      last_check_at: '2026-11-12T12:00:00.000Z',
      next_check_at: '2026-11-12T12:01:00.000Z',
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T12:00:00.000Z',
      tags: ['prod', 'api'],
    }

    const mapped = mapUptimeMonitorResponse(rawMonitor)
    expect(mapped.id).toBe(5)
    expect(mapped.serviceId).toBe(10)
    expect(mapped.isPaused).toBe(false)
    expect(mapped.isCritical).toBe(true)
    expect(mapped.targetUrl).toBe('https://api.example.com/health')
    expect(mapped.targetHost).toBeNull()
    expect(mapped.tags).toEqual(['prod', 'api'])
  })

  it('maps monitor with projectId, last_checked_at and last_response_time_ms', () => {
    const raw = {
      id: 6,
      project_id: 2,
      service_id: 10,
      name: 'TCP Check',
      type: 'tcp' as const,
      state: 'DEGRADED' as const,
      interval_seconds: 30,
      timeout_seconds: 5,
      consecutive_failures: 1,
      state_changed_at: '2026-11-12T12:00:00.000Z',
      critical: 1,
      target_host: 'db.example.com',
      target_port: 5432,
      assertions: [],
      last_checked_at: '2026-11-12T12:05:00.000Z',
      last_response_time_ms: 250,
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T12:05:00.000Z',
    }
    const mapped = mapUptimeMonitorResponse(raw as unknown as RawUptimeMonitorResponse)
    expect(mapped.projectId).toBe(2)
    expect(mapped.isCritical).toBe(true)
    expect(mapped.lastCheckAt).toBe('2026-11-12T12:05:00.000Z')
    expect(mapped.responseTimeMs).toBe(250)
  })

  it('maps monitor with target_host and null target_url', () => {
    const raw = {
      id: 7,
      service_id: 11,
      name: 'Redis',
      type: 'tcp' as const,
      state: 'UP' as const,
      interval_seconds: 60,
      timeout_seconds: 5,
      consecutive_failures: 0,
      target_host: 'redis.internal',
      target_port: 6379,
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T00:00:00.000Z',
    }
    const mapped = mapUptimeMonitorResponse(raw as unknown as RawUptimeMonitorResponse)
    expect(mapped.targetHost).toBe('redis.internal')
    expect(mapped.targetUrl).toBeNull()
  })

  it('maps monitor metrics response', () => {
    const rawMetrics: RawMonitorMetricsResponse = {
      monitor_id: 42,
      availability: {
        uptime_24h: 99.8,
        uptime_7d: 99.5,
        uptime_30d: 99.0,
        uptime_1y: 98.5,
      },
      latency: {
        current: 45,
        avg: 50.2,
        min: 20,
        max: 300,
        p95: 120,
      },
      raw_checks: [
        {
          id: 1,
          monitor_id: 42,
          state: 'UP',
          status_code: 200,
          response_time_ms: 45.2,
          dns_time_ms: 5.1,
          tcp_time_ms: 10.2,
          tls_time_ms: 15.0,
          ttfb_ms: 14.9,
          response_size_bytes: 1024,
          assertions_result: [{ type: 'status_code', passed: true }],
          error_message: null,
          checked_at: '2026-11-12T10:00:00.000Z',
        },
      ],
      hourly_rollups: [
        {
          monitor_id: 42,
          hour_bucket: '2026-11-12T09:00:00.000Z',
          total_checks: 60,
          up_checks: 60,
          degraded_checks: 0,
          down_checks: 0,
          uptime_pct: 100,
          min_response_ms: 40,
          max_response_ms: 100,
          avg_response_ms: 52,
          p95_response_ms: 80,
        },
      ],
    }

    const mapped = mapMonitorMetricsResponse(rawMetrics)
    expect(mapped.monitorId).toBe(42)
    expect(mapped.availability.uptime24h).toBe(99.8)
    expect(mapped.latency.p95).toBe(120)
    expect(mapped.rawChecks).toHaveLength(1)
    expect(mapped.rawChecks[0].dnsTimeMs).toBe(5.1)
    expect(mapped.rawChecks[0].assertionsResult?.[0].passed).toBe(true)
    expect(mapped.hourlyRollups).toHaveLength(1)
    expect(mapped.hourlyRollups[0].uptimePct).toBe(100)
  })
})
