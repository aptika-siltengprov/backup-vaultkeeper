import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import { getMonitorMetrics } from './uptime-metrics-service.js'

describe('uptime-metrics-service', () => {
  let projectId: number
  let serviceId: number
  let monitorId: number

  beforeEach(() => {
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()

    const nowIso = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get('Metrics Proj', 'metrics-proj', null, nowIso, nowIso) as { id: number }
    projectId = proj.id

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get(projectId, 'Metrics Svc', null, nowIso, nowIso) as { id: number }
    serviceId = svc.id

    const mon = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_url, last_response_time_ms, created_at, updated_at
        ) VALUES (?, ?, ?, 'http', 'UP', 1, 'https://example.com', 45.5, ?, ?) RETURNING id`,
      )
      .get(projectId, serviceId, 'Metrics Monitor', nowIso, nowIso) as { id: number }
    monitorId = mon.id
  })

  it('returns null stats when no checks recorded', () => {
    // Reset monitor without last_response_time_ms
    db.prepare('UPDATE uptime_monitors SET last_response_time_ms = NULL WHERE id = ?').run(
      monitorId,
    )

    const metrics = getMonitorMetrics(monitorId, new Date('2026-11-12T12:00:00.000Z'))

    expect(metrics.monitor_id).toBe(monitorId)
    expect(metrics.latency.current).toBeNull()
    expect(metrics.latency.avg).toBeNull()
    expect(metrics.latency.p95).toBeNull()
    expect(metrics.availability.uptime_24h).toBeNull()
    expect(metrics.raw_checks).toEqual([])
    expect(metrics.hourly_rollups).toEqual([])
  })

  it('calculates availability and latency statistics including P95', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')

    // Add 10 check results with varying latencies: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
    // 9 UP, 1 DOWN
    const checkedAt = new Date('2026-11-12T11:30:00.000Z').toISOString()
    const latencies = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]

    for (let i = 0; i < latencies.length; i++) {
      const state = i === 9 ? 'DOWN' : 'UP'
      db.prepare(
        `
        INSERT INTO uptime_check_results (
          monitor_id, state, response_time_ms, dns_time_ms, tcp_time_ms, tls_time_ms, ttfb_ms,
          assertions_result_json, checked_at
        ) VALUES (?, ?, ?, 5, 10, 15, 20, ?, ?)
      `,
      ).run(
        monitorId,
        state,
        latencies[i],
        JSON.stringify([{ type: 'status_code', passed: state === 'UP' }]),
        checkedAt,
      )
    }

    // Add hourly rollups
    const hourBucket = '2026-11-12T11:00:00.000Z'
    db.prepare(
      `
      INSERT INTO uptime_hourly_metrics (
        monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
        uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
      ) VALUES (?, ?, 10, 9, 0, 1, 90.0, 10, 100, 55, 100)
    `,
    ).run(monitorId, hourBucket)

    const metrics = getMonitorMetrics(monitorId, now)

    expect(metrics.monitor_id).toBe(monitorId)
    // 9 out of 10 up => 90%
    expect(metrics.availability.uptime_24h).toBe(90)
    expect(metrics.latency.min).toBe(10)
    expect(metrics.latency.max).toBe(100)
    expect(metrics.latency.avg).toBe(55)
    // P95 of 10 items: ceil(0.95*10) - 1 = index 9 = 100
    expect(metrics.latency.p95).toBe(100)
    expect(metrics.raw_checks).toHaveLength(10)
    expect(metrics.raw_checks[0].assertions_result).toBeDefined()
    expect(metrics.hourly_rollups).toHaveLength(1)
  })
})
