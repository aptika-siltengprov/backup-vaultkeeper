import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../../../db.js'
import {
  executeUptimeSchedulerTick,
  resetLastRetentionRunForTest,
} from './uptime-scheduler.service.js'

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
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM projects').run()

    const now = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const proj = db
      .prepare(
        'INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get('Scheduler Proj', 'SCHED', now, now) as { id: number }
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

  it('throttles retention pruning to at most once per 24 hours', () => {
    resetLastRetentionRunForTest()
    const t1 = new Date('2026-11-12T12:00:00.000Z')
    executeUptimeSchedulerTick(t1)

    // Insert an old check result that should only be pruned when retention runs
    const monId = createMonitor({ name: 'Retention Test Mon' })
    const oldCheckedAt = new Date('2026-10-01T00:00:00.000Z').toISOString()
    db.prepare(
      `
      INSERT INTO uptime_check_results (
        monitor_id, state, response_time_ms, checked_at
      ) VALUES (?, 'UP', 50, ?)
    `,
    ).run(monId, oldCheckedAt)

    // Tick 2: 10 seconds later (within 24h) -> retention should be skipped
    const t2 = new Date('2026-11-12T12:00:10.000Z')
    executeUptimeSchedulerTick(t2)

    const countAfter10s = db
      .prepare('SELECT COUNT(*) as count FROM uptime_check_results WHERE monitor_id = ?')
      .get(monId) as { count: number }
    expect(countAfter10s.count).toBe(1)

    // Tick 3: 24h + 1s later -> retention should execute and prune
    const t3 = new Date('2026-11-13T12:00:01.000Z')
    executeUptimeSchedulerTick(t3)

    const countAfter24h = db
      .prepare('SELECT COUNT(*) as count FROM uptime_check_results WHERE monitor_id = ?')
      .get(monId) as { count: number }
    expect(countAfter24h.count).toBe(0)
  })

  it('skips enqueueing and stale-state transitions for monitors of archived projects until restored', () => {
    const monId = createMonitor({
      state: 'UP',
      interval_seconds: 60,
      last_checked_at: '2026-11-12T11:50:00.000Z',
    })

    db.prepare('UPDATE projects SET archived_at = ? WHERE id = ?').run(
      '2026-11-12T11:55:00.000Z',
      projectId,
    )

    const tickArchived = executeUptimeSchedulerTick(new Date('2026-11-12T12:00:00.000Z'))
    expect(tickArchived.enqueued).toBe(0)
    expect(tickArchived.staleToUnknown).toBe(0)
    const monArchived = db.prepare('SELECT state FROM uptime_monitors WHERE id = ?').get(monId) as {
      state: string
    }
    expect(monArchived.state).toBe('UP')

    // Restore project
    db.prepare('UPDATE projects SET archived_at = NULL WHERE id = ?').run(projectId)
    const tickRestored = executeUptimeSchedulerTick(new Date('2026-11-12T12:00:00.000Z'))
    expect(tickRestored.enqueued).toBe(1)
    expect(tickRestored.staleToUnknown).toBe(1)
  })
})
