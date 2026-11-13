import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import {
  getMonitorMetrics,
  computeP95,
  calculateAvailability,
  calculateBatchAvailability,
  floorToHourIso,
  recordHourlyRollup,
} from './uptime-metrics-service.js'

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

  it('computeP95 calculates 95th percentile correctly', () => {
    expect(computeP95([])).toBeNull()
    expect(computeP95([100])).toBe(100)
    // 20 items: 1..20. rank = ceil(0.95 * 20) - 1 = 19 - 1 = 18 => 19
    const items = Array.from({ length: 20 }, (_, i) => (i + 1) * 10)
    expect(computeP95(items)).toBe(190)
  })

  it('floorToHourIso floors arbitrary timestamp to :00:00.000Z', () => {
    expect(floorToHourIso('2026-11-12T14:35:42.123Z')).toBe('2026-11-12T14:00:00.000Z')
  })

  it('includes boundary hour in availability calculation when queried at non-zero minutes', () => {
    // Add hourly metric for 11:00 bucket
    db.prepare(
      `
      INSERT INTO uptime_hourly_metrics (
        monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
        uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
      ) VALUES (?, '2026-11-12T11:00:00.000Z', 10, 10, 0, 0, 100.0, 10, 20, 15, 20)
    `,
    ).run(monitorId)

    // sinceIso is 11:35 (after 11:00). Flooring ensures 11:00 bucket is included.
    const avail = calculateAvailability({
      monitorId,
      sinceIso: '2026-11-12T11:35:00.000Z',
    })
    expect(avail).toBe(100)
  })

  it('calculates latency statistics over full 24h window (exceeding 100 checks)', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')

    // Insert 120 checks in 24h: 119 checks with latency 50ms, 1 older check with latency 500ms
    for (let i = 0; i < 120; i++) {
      const checkedAt = new Date(now.getTime() - (i + 1) * 60 * 1000).toISOString()
      const lat = i === 119 ? 500 : 50
      db.prepare(
        `
        INSERT INTO uptime_check_results (
          monitor_id, state, response_time_ms, checked_at
        ) VALUES (?, 'UP', ?, ?)
      `,
      ).run(monitorId, lat, checkedAt)
    }

    const metrics = getMonitorMetrics(monitorId, now)
    // Raw checks are capped at 100
    expect(metrics.raw_checks).toHaveLength(100)
    // But latency max must see the 120th check (500ms) within 24h
    expect(metrics.latency.max).toBe(500)
  })

  it('filters raw checks and hourly rollups by requested window', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')
    const nowMs = now.getTime()

    // Insert raw checks: 2h ago (in 24h), 3d ago (in 7d), 10d ago (in 14d), 20d ago (> 14d)
    const t2h = new Date(nowMs - 2 * 3600 * 1000).toISOString()
    const t3d = new Date(nowMs - 3 * 86400 * 1000).toISOString()
    const t10d = new Date(nowMs - 10 * 86400 * 1000).toISOString()
    const t20d = new Date(nowMs - 20 * 86400 * 1000).toISOString()

    for (const [t, lat] of [
      [t2h, 20],
      [t3d, 30],
      [t10d, 40],
      [t20d, 50],
    ] as const) {
      db.prepare(
        'INSERT INTO uptime_check_results (monitor_id, state, response_time_ms, checked_at) VALUES (?, ?, ?, ?)',
      ).run(monitorId, 'UP', lat, t)
    }

    // Insert hourly rollups: 15d ago (in 30d), 60d ago (in 90d), 180d ago (in 1y), 400d ago (> 1y)
    const b15d = new Date(nowMs - 15 * 86400 * 1000).toISOString()
    const b60d = new Date(nowMs - 60 * 86400 * 1000).toISOString()
    const b180d = new Date(nowMs - 180 * 86400 * 1000).toISOString()
    const b400d = new Date(nowMs - 400 * 86400 * 1000).toISOString()

    for (const b of [b15d, b60d, b180d, b400d]) {
      db.prepare(
        `INSERT INTO uptime_hourly_metrics (
          monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks, uptime_pct
        ) VALUES (?, ?, 10, 10, 0, 0, 100.0)`,
      ).run(monitorId, b)
    }

    // Default: rawWindow = 24h, hourlyWindow = 30d
    const mDefault = getMonitorMetrics(monitorId, { now })
    expect(mDefault.raw_checks).toHaveLength(1)
    expect(mDefault.raw_checks[0].checked_at).toBe(t2h)
    expect(mDefault.hourly_rollups).toHaveLength(1)
    expect(mDefault.hourly_rollups[0].hour_bucket).toBe(b15d)

    // Window 7d raw, 90d hourly
    const m7d90d = getMonitorMetrics(monitorId, { now, rawWindow: '7d', hourlyWindow: '90d' })
    expect(m7d90d.raw_checks).toHaveLength(2)
    expect(m7d90d.hourly_rollups).toHaveLength(2)

    // Window 14d raw, 1y hourly
    const m14d1y = getMonitorMetrics(monitorId, { now, rawWindow: '14d', hourlyWindow: '1y' })
    expect(m14d1y.raw_checks).toHaveLength(3)
    expect(m14d1y.hourly_rollups).toHaveLength(3)
  })

  it('recordHourlyRollup computes aggregate stats and upserts into uptime_hourly_metrics', () => {
    const nowIso = '2026-11-12T14:25:30.000Z'
    // Insert samples into uptime_check_results in the 14:00 bucket
    db.prepare(
      `
      INSERT INTO uptime_check_results (monitor_id, state, response_time_ms, checked_at)
      VALUES (?, 'UP', 50, '2026-11-12T14:05:00.000Z'),
             (?, 'DEGRADED', 200, '2026-11-12T14:10:00.000Z'),
             (?, 'DOWN', 0, '2026-11-12T14:15:00.000Z')
    `,
    ).run(monitorId, monitorId, monitorId)

    recordHourlyRollup({
      monitorId,
      nowIso,
    })

    const row = db
      .prepare('SELECT * FROM uptime_hourly_metrics WHERE monitor_id = ? AND hour_bucket = ?')
      .get(monitorId, '2026-11-12T14:00:00.000Z') as {
      total_checks: number
      up_checks: number
      degraded_checks: number
      down_checks: number
      uptime_pct: number
      min_response_ms: number
      max_response_ms: number
      avg_response_ms: number
      p95_response_ms: number
    }

    expect(row).toBeDefined()
    expect(row.total_checks).toBe(3)
    expect(row.up_checks).toBe(1)
    expect(row.degraded_checks).toBe(1)
    expect(row.down_checks).toBe(1)
    // 2 out of 3 UP/DEGRADED => 66.67%
    expect(row.uptime_pct).toBe(66.67)
    expect(row.min_response_ms).toBe(0)
    expect(row.max_response_ms).toBe(200)
    expect(row.avg_response_ms).toBe(83.33)
    expect(row.p95_response_ms).toBe(200)
  })

  describe('calculateBatchAvailability', () => {
    it('returns empty map for empty monitor list', () => {
      const result = calculateBatchAvailability([], '2026-11-12T12:00:00.000Z')
      expect(result.size).toBe(0)
    })

    it('calculates availability from hourly rollups and falls back to raw checks per monitor', () => {
      // Create a second monitor
      const nowIso = new Date('2026-11-12T12:00:00.000Z').toISOString()
      const mon2 = db
        .prepare(
          `INSERT INTO uptime_monitors (
            project_id, service_id, name, type, state, critical, target_url, last_response_time_ms, created_at, updated_at
          ) VALUES (?, ?, ?, 'http', 'UP', 1, 'https://example.com/2', 30.0, ?, ?) RETURNING id`,
        )
        .get(projectId, serviceId, 'Monitor 2', nowIso, nowIso) as { id: number }
      const monitorId2 = mon2.id

      // Monitor 1 has hourly metrics: 10 total, 9 up, 1 down => 90%
      db.prepare(
        `INSERT INTO uptime_hourly_metrics (
          monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
          uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
        ) VALUES (?, '2026-11-12T11:00:00.000Z', 10, 8, 1, 1, 90.0, 10, 100, 50, 100)`,
      ).run(monitorId)

      // Monitor 2 has NO hourly metrics, only raw checks: 4 checks (2 UP, 1 DEGRADED, 1 DOWN) => 75%
      const checkTimes = [
        '2026-11-12T11:10:00.000Z',
        '2026-11-12T11:20:00.000Z',
        '2026-11-12T11:30:00.000Z',
        '2026-11-12T11:40:00.000Z',
      ]
      const states = ['UP', 'DEGRADED', 'UP', 'DOWN']
      for (let i = 0; i < 4; i++) {
        db.prepare(
          `INSERT INTO uptime_check_results (
            monitor_id, state, response_time_ms, checked_at
          ) VALUES (?, ?, 50, ?)`,
        ).run(monitorId2, states[i], checkTimes[i])
      }

      const sinceIso = '2026-11-12T10:00:00.000Z'
      const batchResult = calculateBatchAvailability([monitorId, monitorId2], sinceIso)

      expect(batchResult.get(monitorId)).toBe(90)
      expect(batchResult.get(monitorId2)).toBe(75)

      // Test single-monitor calculateAvailability delegation
      expect(calculateAvailability({ monitorId, sinceIso })).toBe(90)
      expect(calculateAvailability({ monitorId: monitorId2, sinceIso })).toBe(75)
    })
  })
})
