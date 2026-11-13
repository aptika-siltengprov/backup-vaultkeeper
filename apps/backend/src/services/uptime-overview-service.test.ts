import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import { getUptimeOverview } from './uptime-overview-service.js'

describe('uptime-overview-service', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM uptime_check_queue').run()
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_system_heartbeats').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()
  })

  it('returns empty overview when database is clean', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')
    const overview = getUptimeOverview(now)

    expect(overview.fleet_counts).toEqual({
      up: 0,
      degraded: 0,
      down: 0,
      unknown: 0,
      paused: 0,
      total: 0,
    })
    expect(overview.fleet_uptime_pct).toBeNull()
    expect(overview.project_summaries).toEqual([])
    expect(overview.active_incidents).toEqual([])
    expect(overview.recent_recoveries).toEqual([])
    expect(overview.ssl_warnings).toEqual([])
    expect(overview.response_time_trends).toEqual([])
    expect(overview.self_monitoring.scheduler.healthy).toBe(false)
    expect(overview.self_monitoring.worker.healthy).toBe(false)
    expect(overview.self_monitoring.queue_depth).toBe(0)
    expect(overview.self_monitoring.max_queue_delay_seconds).toBeNull()
  })

  it('aggregates fleet counts, project summaries, incidents, and self-monitoring diagnostics', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')
    const nowIso = now.toISOString()

    // 1. Project & Services
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get('Overview Proj', 'overview-proj', nowIso, nowIso) as { id: number }

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get(proj.id, 'Overview Svc', nowIso, nowIso) as { id: number }

    // 2. Monitors with various states
    const monUp = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_url, created_at, updated_at
        ) VALUES (?, ?, 'Mon UP', 'http', 'UP', 1, 'https://up.com', ?, ?) RETURNING id`,
      )
      .get(proj.id, svc.id, nowIso, nowIso) as { id: number }

    const monDown = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_url, created_at, updated_at
        ) VALUES (?, ?, 'Mon DOWN', 'http', 'DOWN', 1, 'https://down.com', ?, ?) RETURNING id`,
      )
      .get(proj.id, svc.id, nowIso, nowIso) as { id: number }

    const monSsl = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_host, ssl_warn_days, ssl_days_remaining, ssl_expires_at, created_at, updated_at
        ) VALUES (?, ?, 'SSL Mon', 'ssl', 'DEGRADED', 1, 'expiring.com', 14, 5, ?, ?, ?) RETURNING id`,
      )
      .get(proj.id, svc.id, '2026-11-17T12:00:00.000Z', nowIso, nowIso) as { id: number }

    // 3. Hourly metrics for fleet uptime and trends
    const hourBucket = '2026-11-12T11:00:00.000Z'
    db.prepare(
      `
      INSERT INTO uptime_hourly_metrics (
        monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
        uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
      ) VALUES
        (?, ?, 10, 10, 0, 0, 100.0, 20, 50, 35.0, 50),
        (?, ?, 30, 0, 0, 30, 0.0, 100, 200, 150.0, 200)
    `,
    ).run(monUp.id, hourBucket, monDown.id, hourBucket)

    // 4. Incidents: 1 active, 1 recovered
    db.prepare(
      `
      INSERT INTO uptime_incidents (
        monitor_id, title, severity, status, source, started_at, created_at, updated_at
      ) VALUES (?, 'Active Outage', 'down', 'open', 'auto', ?, ?, ?)
    `,
    ).run(monDown.id, nowIso, nowIso, nowIso)

    const resolvedAt = new Date(now.getTime() - 1000).toISOString()
    db.prepare(
      `
      INSERT INTO uptime_incidents (
        monitor_id, title, severity, status, source, started_at, resolved_at, duration_seconds, created_at, updated_at
      ) VALUES (?, 'Recovered Issue', 'down', 'resolved', 'auto', ?, ?, 60, ?, ?)
    `,
    ).run(monUp.id, nowIso, resolvedAt, nowIso, nowIso)

    // 5. System Heartbeats
    const recentHeartbeat = new Date(now.getTime() - 5000).toISOString() // 5s ago
    db.prepare(
      `
      INSERT INTO uptime_system_heartbeats (component, last_heartbeat_at, last_execution_at)
      VALUES
        ('scheduler', ?, ?),
        ('worker', ?, ?)
    `,
    ).run(recentHeartbeat, recentHeartbeat, recentHeartbeat, recentHeartbeat)

    // 6. Check queue
    const scheduledPast = new Date(now.getTime() - 15000).toISOString() // 15s delay
    db.prepare(
      `
      INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at)
      VALUES (?, 'pending', ?, ?)
    `,
    ).run(monSsl.id, scheduledPast, scheduledPast)

    const overview = getUptimeOverview(now)

    // Verify fleet counts
    expect(overview.fleet_counts.total).toBe(3)
    expect(overview.fleet_counts.up).toBe(1)
    expect(overview.fleet_counts.down).toBe(1)
    expect(overview.fleet_counts.degraded).toBe(1)

    // 10 up checks out of 40 total checks = 25%
    expect(overview.fleet_uptime_pct).toBe(25)

    // Project summary
    expect(overview.project_summaries).toHaveLength(1)
    expect(overview.project_summaries[0].name).toBe('Overview Proj')
    expect(overview.project_summaries[0].health_state).toBe('DOWN')
    expect(overview.project_summaries[0].total_monitors).toBe(3)

    // Active incidents
    expect(overview.active_incidents).toHaveLength(1)
    expect(overview.active_incidents[0].title).toBe('Active Outage')

    // Recent recoveries
    expect(overview.recent_recoveries).toHaveLength(1)
    expect(overview.recent_recoveries[0].title).toBe('Recovered Issue')

    // SSL warnings
    expect(overview.ssl_warnings).toHaveLength(1)
    expect(overview.ssl_warnings[0].monitor_name).toBe('SSL Mon')
    expect(overview.ssl_warnings[0].ssl_days_remaining).toBe(5)

    // Response time trends: weighted by total checks (35*10 + 150*30) / 40 = 121.25
    expect(overview.response_time_trends).toHaveLength(1)
    expect(overview.response_time_trends[0].avg_response_ms).toBe(121.25)

    // Self-monitoring
    expect(overview.self_monitoring.scheduler.healthy).toBe(true)
    expect(overview.self_monitoring.scheduler.heartbeat_age_seconds).toBe(5)
    expect(overview.self_monitoring.worker.healthy).toBe(true)
    expect(overview.self_monitoring.worker.heartbeat_age_seconds).toBe(5)
    expect(overview.self_monitoring.queue_depth).toBe(1)
    expect(overview.self_monitoring.max_queue_delay_seconds).toBe(15)
  })

  it('excludes paused monitors from ssl expiration warnings', () => {
    const nowIso = new Date().toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get('Paused SSL Proj', 'paused-ssl-proj', nowIso, nowIso) as { id: number }

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get(proj.id, 'Paused SSL Svc', nowIso, nowIso) as { id: number }

    const monPaused = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_host, ssl_warn_days, ssl_days_remaining, ssl_expires_at, created_at, updated_at
        ) VALUES (?, ?, 'Paused SSL Mon', 'ssl', 'PAUSED', 1, 'paused.com', 14, 3, '2026-11-16T00:00:00.000Z', ?, ?) RETURNING id`,
      )
      .get(proj.id, svc.id, nowIso, nowIso) as { id: number }

    const overview = getUptimeOverview(new Date())
    expect(overview.ssl_warnings.find((w) => w.monitor_id === monPaused.id)).toBeUndefined()
  })
})
