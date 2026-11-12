import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import { executeUptimeSchedulerTick } from './uptime-scheduler-service.js'

describe('uptime-scheduler-service: executeUptimeSchedulerTick', () => {
  let projectId: number
  let serviceId: number

  beforeEach(() => {
    // Clear tables in reverse dependency order
    db.prepare('DELETE FROM uptime_check_queue').run()
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_system_heartbeats').run()
    db.prepare('DELETE FROM uptime_monitor_tags').run()
    db.prepare('DELETE FROM uptime_tags').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()

    const now = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get('Scheduler Proj', 'sched-proj', now, now) as { id: number }
    projectId = proj.id

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get(projectId, 'Scheduler Svc', now, now) as { id: number }
    serviceId = svc.id
  })

  function createMonitor(overrides: Record<string, unknown> = {}): number {
    const now = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const stmt = db.prepare(`
      INSERT INTO uptime_monitors (
        project_id, service_id, name, type, state, interval_seconds,
        target_url, last_checked_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
    `)
    const res = stmt.get(
      projectId,
      serviceId,
      overrides.name ?? 'Test Monitor',
      overrides.type ?? 'http',
      overrides.state ?? 'UNKNOWN',
      overrides.interval_seconds ?? 60,
      overrides.target_url ?? 'https://example.com',
      overrides.last_checked_at ?? null,
      overrides.created_at ?? now,
      overrides.updated_at ?? now,
    ) as { id: number }
    return res.id
  }

  it('enqueues due monitors when last_checked_at is null', () => {
    const monId = createMonitor({ name: 'Never Checked', last_checked_at: null })
    const now = new Date('2026-11-12T12:00:00.000Z')

    const summary = executeUptimeSchedulerTick(now)

    expect(summary.enqueued).toBe(1)
    const queue = db
      .prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?')
      .get(monId) as any
    expect(queue).toBeDefined()
    expect(queue.status).toBe('pending')
    expect(queue.scheduled_at).toBe(now.toISOString())
  })

  it('enqueues due monitors when interval_seconds elapsed since last_checked_at', () => {
    // interval = 60s, last_checked 65s ago
    const lastChecked = new Date('2026-11-12T11:58:55.000Z').toISOString()
    const monId = createMonitor({
      name: 'Elapsed Monitor',
      interval_seconds: 60,
      last_checked_at: lastChecked,
    })
    const now = new Date('2026-11-12T12:00:00.000Z')

    const summary = executeUptimeSchedulerTick(now)

    expect(summary.enqueued).toBe(1)
    const queue = db
      .prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?')
      .get(monId) as any
    expect(queue).toBeDefined()
  })

  it('does not enqueue monitors if interval has not elapsed', () => {
    // interval = 60s, checked 30s ago
    const lastChecked = new Date('2026-11-12T11:59:30.000Z').toISOString()
    const monId = createMonitor({
      name: 'Recent Monitor',
      interval_seconds: 60,
      last_checked_at: lastChecked,
    })
    const now = new Date('2026-11-12T12:00:00.000Z')

    const summary = executeUptimeSchedulerTick(now)

    expect(summary.enqueued).toBe(0)
    const queue = db.prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?').get(monId)
    expect(queue).toBeUndefined()
  })

  it('ignores PAUSED monitors', () => {
    const monId = createMonitor({
      name: 'Paused Monitor',
      state: 'PAUSED',
      last_checked_at: null,
    })
    const now = new Date('2026-11-12T12:00:00.000Z')

    const summary = executeUptimeSchedulerTick(now)

    expect(summary.enqueued).toBe(0)
    const queue = db.prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?').get(monId)
    expect(queue).toBeUndefined()
  })

  it('does not duplicate queue item if already pending or running', () => {
    const monId = createMonitor({ name: 'Already Queued', last_checked_at: null })
    const now = new Date('2026-11-12T12:00:00.000Z')

    db.prepare(
      `
      INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at)
      VALUES (?, 'pending', ?, ?)
    `,
    ).run(monId, now.toISOString(), now.toISOString())

    const summary = executeUptimeSchedulerTick(now)

    expect(summary.enqueued).toBe(0)
    const count = db
      .prepare('SELECT COUNT(*) as count FROM uptime_check_queue WHERE monitor_id = ?')
      .get(monId) as { count: number }
    expect(count.count).toBe(1)
  })

  it('reclaims expired running leases older than 60s back to pending', () => {
    const monId = createMonitor({ name: 'Lease Expired', last_checked_at: null })
    const now = new Date('2026-11-12T12:00:00.000Z')
    const expiredLease = new Date('2026-11-12T11:59:00.000Z').toISOString() // >60s before 12:00:00

    db.prepare(
      `
      INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, leased_until, worker_id, created_at)
      VALUES (?, 'running', ?, ?, 'worker-1', ?)
    `,
    ).run(monId, expiredLease, expiredLease, expiredLease)

    const summary = executeUptimeSchedulerTick(now)

    expect(summary.reclaimedLeases).toBe(1)
    const queue = db
      .prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?')
      .get(monId) as any
    expect(queue.status).toBe('pending')
    expect(queue.leased_until).toBeNull()
    expect(queue.worker_id).toBeNull()
  })

  it('transitions active monitors without result for 3x interval to UNKNOWN', () => {
    // interval = 60s, 3x interval = 180s. Last checked 200s ago. State was UP.
    const lastChecked = new Date('2026-11-12T11:56:40.000Z').toISOString() // 200s ago
    const monId = createMonitor({
      name: 'Stale Monitor',
      state: 'UP',
      interval_seconds: 60,
      last_checked_at: lastChecked,
    })
    const now = new Date('2026-11-12T12:00:00.000Z')

    const summary = executeUptimeSchedulerTick(now)

    expect(summary.staleToUnknown).toBe(1)
    const mon = db.prepare('SELECT state FROM uptime_monitors WHERE id = ?').get(monId) as {
      state: string
    }
    expect(mon.state).toBe('UNKNOWN')
  })

  it('updates uptime_system_heartbeats for scheduler', () => {
    const now = new Date('2026-11-12T12:00:00.000Z')

    executeUptimeSchedulerTick(now)

    const hb = db
      .prepare('SELECT * FROM uptime_system_heartbeats WHERE component = ?')
      .get('scheduler') as any
    expect(hb).toBeDefined()
    expect(hb.last_heartbeat_at).toBe(now.toISOString())
    expect(hb.last_execution_at).toBe(now.toISOString())
  })
})
