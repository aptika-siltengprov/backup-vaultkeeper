import { describe, it, expect } from 'vitest'
import { mapUptimeOverviewResponse } from './overview.js'

describe('overview type mapper', () => {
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
})
