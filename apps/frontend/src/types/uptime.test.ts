import { describe, it, expect } from 'vitest'
import {
  mapUptimeOverviewResponse,
  mapUptimeProjectResponse,
  mapUptimeMonitorResponse,
  mapUptimeIncidentResponse,
  mapMonitorMetricsResponse,
  type RawUptimeMonitorResponse,
  type RawMonitorMetricsResponse,
} from './uptime'

describe('uptime mappers', () => {
  it('maps raw overview API response to camelCase domain model', () => {
    const raw = {
      fleet_counts: {
        up: 10,
        degraded: 2,
        down: 1,
        unknown: 0,
        paused: 3,
        total: 16,
      },
      fleet_uptime_pct: 99.85,
      project_summaries: [
        {
          id: 1,
          name: 'Core API',
          slug: 'core-api',
          health_state: 'UP' as const,
          total_monitors: 5,
        },
      ],
      active_incidents: [
        {
          id: 101,
          monitor_id: 12,
          monitor_name: 'Auth Health',
          cause: 'Timeout 5000ms',
          status: 'investigating' as const,
          started_at: '2026-11-12T10:00:00.000Z',
          acknowledged_at: null,
          resolved_at: null,
          duration_seconds: 3600,
        },
      ],
      recent_recoveries: [
        {
          id: 100,
          monitor_id: 11,
          monitor_name: 'Billing DB',
          cause: 'Connection refused',
          status: 'resolved' as const,
          started_at: '2026-11-12T08:00:00.000Z',
          acknowledged_at: null,
          resolved_at: '2026-11-12T09:00:00.000Z',
          duration_seconds: 3600,
        },
      ],
      ssl_warnings: [
        {
          monitor_id: 15,
          monitor_name: 'Main Portal',
          target_host: 'example.com',
          target_port: 443,
          ssl_days_remaining: 5,
          ssl_expires_at: '2026-11-17T00:00:00.000Z',
        },
      ],
      response_time_trends: [
        {
          hour_bucket: '2026-11-12T00:00:00.000Z',
          avg_response_ms: 142.5,
        },
      ],
      self_monitoring: {
        scheduler: {
          healthy: true,
          heartbeat_age_seconds: 4,
          last_heartbeat_at: '2026-11-12T12:00:00.000Z',
          last_execution_at: '2026-11-12T12:00:00.000Z',
        },
        worker: {
          healthy: true,
          heartbeat_age_seconds: 2,
          last_heartbeat_at: '2026-11-12T12:00:02.000Z',
          last_execution_at: '2026-11-12T12:00:02.000Z',
        },
        queue_depth: 0,
        max_queue_delay_seconds: 0,
        last_execution_timestamp: '2026-11-12T12:00:02.000Z',
      },
    }

    const mapped = mapUptimeOverviewResponse(raw)

    expect(mapped).toEqual({
      fleetCounts: {
        up: 10,
        degraded: 2,
        down: 1,
        unknown: 0,
        paused: 3,
        total: 16,
      },
      fleetUptimePct: 99.85,
      projectSummaries: [
        {
          id: 1,
          name: 'Core API',
          slug: 'core-api',
          healthState: 'UP',
          totalMonitors: 5,
        },
      ],
      activeIncidents: [
        {
          id: 101,
          monitorId: 12,
          monitorName: 'Auth Health',
          cause: 'Timeout 5000ms',
          status: 'investigating',
          startedAt: '2026-11-12T10:00:00.000Z',
          acknowledgedAt: null,
          resolvedAt: null,
          durationSeconds: 3600,
        },
      ],
      recentRecoveries: [
        {
          id: 100,
          monitorId: 11,
          monitorName: 'Billing DB',
          cause: 'Connection refused',
          status: 'resolved',
          startedAt: '2026-11-12T08:00:00.000Z',
          acknowledgedAt: null,
          resolvedAt: '2026-11-12T09:00:00.000Z',
          durationSeconds: 3600,
        },
      ],
      sslWarnings: [
        {
          monitorId: 15,
          monitorName: 'Main Portal',
          targetHost: 'example.com',
          targetPort: 443,
          sslDaysRemaining: 5,
          sslExpiresAt: '2026-11-17T00:00:00.000Z',
        },
      ],
      responseTimeTrends: [
        {
          hourBucket: '2026-11-12T00:00:00.000Z',
          avgResponseMs: 142.5,
        },
      ],
      selfMonitoring: {
        scheduler: {
          healthy: true,
          heartbeatAgeSeconds: 4,
          lastHeartbeatAt: '2026-11-12T12:00:00.000Z',
          lastExecutionAt: '2026-11-12T12:00:00.000Z',
        },
        worker: {
          healthy: true,
          heartbeatAgeSeconds: 2,
          lastHeartbeatAt: '2026-11-12T12:00:02.000Z',
          lastExecutionAt: '2026-11-12T12:00:02.000Z',
        },
        queueDepth: 0,
        maxQueueDelaySeconds: 0,
        lastExecutionTimestamp: '2026-11-12T12:00:02.000Z',
      },
    })
  })

  it('maps project and service response', () => {
    const rawProject = {
      id: 1,
      name: 'Prod',
      slug: 'prod',
      description: 'Production',
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T00:00:00.000Z',
      health_state: 'DEGRADED' as const,
      services: [
        {
          id: 10,
          project_id: 1,
          name: 'Web',
          slug: 'web',
          description: null,
          created_at: '2026-11-12T00:00:00.000Z',
          updated_at: '2026-11-12T00:00:00.000Z',
          monitors_count: 2,
          health_state: 'UP' as const,
        },
      ],
    }

    const mapped = mapUptimeProjectResponse(rawProject)
    expect(mapped.id).toBe(1)
    expect(mapped.healthState).toBe('DEGRADED')
    expect(mapped.services[0].projectId).toBe(1)
    expect(mapped.services[0].monitorsCount).toBe(2)
  })

  it('maps project with services_count and monitors_count', () => {
    const rawProject = {
      id: 2,
      name: 'Backend',
      slug: 'backend',
      description: null,
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T00:00:00.000Z',
      health_state: 'DOWN' as const,
      services_count: 3,
      monitors_count: 8,
    }
    const mapped = mapUptimeProjectResponse(rawProject)
    expect(mapped.servicesCount).toBe(3)
    expect(mapped.monitorsCount).toBe(8)
    expect(mapped.healthState).toBe('DOWN')
  })
  it('maps project with undefined counts when neither counts nor services are provided', () => {
    const rawProject = {
      id: 2,
      name: 'Empty Project',
      slug: 'empty-project',
      description: null,
      created_at: '2026-11-12T00:00:00.000Z',
      updated_at: '2026-11-12T00:00:00.000Z',
    }
    const mapped = mapUptimeProjectResponse(rawProject)
    expect(mapped.servicesCount).toBeUndefined()
    expect(mapped.monitorsCount).toBeUndefined()
  })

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

  it('maps incident record', () => {
    const rawIncident = {
      id: 50,
      monitor_id: 5,
      monitor_name: 'API Ping',
      cause: '503 Service Unavailable',
      status: 'resolved' as const,
      started_at: '2026-11-12T10:00:00.000Z',
      acknowledged_at: '2026-11-12T10:05:00.000Z',
      resolved_at: '2026-11-12T10:30:00.000Z',
      duration_seconds: 1800,
    }

    const mapped = mapUptimeIncidentResponse(rawIncident)
    expect(mapped.id).toBe(50)
    expect(mapped.monitorId).toBe(5)
    expect(mapped.status).toBe('resolved')
    expect(mapped.durationSeconds).toBe(1800)
  })

  it('maps incident with events, title, and project/service info', () => {
    const rawIncident = {
      id: 51,
      monitor_id: 5,
      monitor_name: 'API Ping',
      project_id: 1,
      project_name: 'Production',
      service_id: 2,
      service_name: 'Backend',
      title: 'Database connection failed',
      severity: 'down' as const,
      status: 'open' as const,
      source: 'auto' as const,
      started_at: '2026-11-12T10:00:00.000Z',
      resolved_at: null,
      duration_seconds: null,
      events: [
        {
          id: 1,
          incident_id: 51,
          event_type: 'detected' as const,
          message: 'Check failed 2 consecutive times',
          created_at: '2026-11-12T10:00:00.000Z',
        },
      ],
    }

    const mapped = mapUptimeIncidentResponse(rawIncident)
    expect(mapped.title).toBe('Database connection failed')
    expect(mapped.projectName).toBe('Production')
    expect(mapped.serviceName).toBe('Backend')
    expect(mapped.events).toHaveLength(1)
    expect(mapped.events?.[0].eventType).toBe('detected')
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
