import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import { pruneUptimeRetention } from './uptime-retention-service.js'

describe('uptime-retention-service', () => {
  let monitorId: number

  beforeEach(() => {
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()

    const nowIso = new Date().toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get('Retention Project', 'retention-proj', null, nowIso, nowIso) as { id: number }

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get(proj.id, 'Retention Service', null, nowIso, nowIso) as { id: number }

    const mon = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_url, created_at, updated_at
        ) VALUES (?, ?, ?, 'http', 'UP', 1, 'https://example.com', ?, ?) RETURNING id`,
      )
      .get(proj.id, svc.id, 'Mon 1', nowIso, nowIso) as { id: number }

    monitorId = mon.id
  })

  it('prunes raw check results older than 14 days and preserves newer ones', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')

    // 15 days old (should be pruned)
    const oldCheckedAt = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000).toISOString()
    // 13 days old (should be kept)
    const newCheckedAt = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000).toISOString()

    db.prepare(
      `
      INSERT INTO uptime_check_results (monitor_id, state, response_time_ms, checked_at)
      VALUES (?, 'UP', 100, ?), (?, 'UP', 120, ?)
    `,
    ).run(monitorId, oldCheckedAt, monitorId, newCheckedAt)

    const result = pruneUptimeRetention(now)

    expect(result.prunedResults).toBe(1)

    const remaining = db.prepare('SELECT checked_at FROM uptime_check_results').all() as Array<{
      checked_at: string
    }>
    expect(remaining).toHaveLength(1)
    expect(remaining[0].checked_at).toBe(newCheckedAt)
  })

  it('prunes hourly metrics older than 365 days and preserves newer ones', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')

    // 366 days old (should be pruned)
    const oldHourBucket = new Date(now.getTime() - 366 * 24 * 60 * 60 * 1000).toISOString()
    // 300 days old (should be kept)
    const newHourBucket = new Date(now.getTime() - 300 * 24 * 60 * 60 * 1000).toISOString()

    db.prepare(
      `
      INSERT INTO uptime_hourly_metrics (
        monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks, uptime_pct
      ) VALUES
        (?, ?, 10, 10, 0, 0, 100),
        (?, ?, 10, 10, 0, 0, 100)
    `,
    ).run(monitorId, oldHourBucket, monitorId, newHourBucket)

    const result = pruneUptimeRetention(now)

    expect(result.prunedMetrics).toBe(1)

    const remaining = db.prepare('SELECT hour_bucket FROM uptime_hourly_metrics').all() as Array<{
      hour_bucket: string
    }>
    expect(remaining).toHaveLength(1)
    expect(remaining[0].hour_bucket).toBe(newHourBucket)
  })
})
