import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db.js'
import { initDatabase } from './db-init-service.js'
import { config } from './config/index.js'
import { resetSchedulerState, runSchedulerTick } from './scheduler.js'

vi.mock('./modules/backup/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./modules/backup/index.js')>()
  return {
    ...actual,
    triggerProjectBackup: vi.fn().mockResolvedValue({ id: 'job-1', status: 'triggered' }),
  }
})

describe('scheduler overdue backup alerts & cooldown', () => {
  const originalWebhookUrl = config.backupAlertWebhookUrl
  const originalCooldownHours = config.backupAlertOverdueCooldownHours
  const createdProjectIds: number[] = []
  let targetId: number

  beforeAll(() => {
    initDatabase()
    const nowIso = new Date().toISOString()
    const targetRes = db
      .prepare(
        `INSERT INTO storage_targets (name, type, created_at, updated_at)
         VALUES (?, 'local', ?, ?)`,
      )
      .run(`overdue-sched-target-${Date.now()}`, nowIso, nowIso)
    targetId = Number(targetRes.lastInsertRowid)
  })

  beforeEach(() => {
    resetSchedulerState()
    db.prepare('DELETE FROM process_heartbeats WHERE process_name = ?').run('scheduler')
    config.backupAlertWebhookUrl = 'https://alerts.example.test/webhook'
    config.backupAlertOverdueCooldownHours = 24
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    config.backupAlertWebhookUrl = originalWebhookUrl
    config.backupAlertOverdueCooldownHours = originalCooldownHours
    while (createdProjectIds.length > 0) {
      const id = createdProjectIds.pop()!
      db.prepare('DELETE FROM backup_jobs WHERE project_id = ?').run(id)
      db.prepare('DELETE FROM projects WHERE id = ?').run(id)
    }
  })

  it('emits backup_overdue for active overdue project, persists state, and skips archived projects', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    const now = new Date('2026-11-25T12:00:00.000Z')
    const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString()

    const activeRes = db
      .prepare(
        `INSERT INTO projects (name, key, expected_backup_interval_hours, created_at, updated_at)
         VALUES (?, ?, 1, ?, ?)`,
      )
      .run(`OverdueActive-${Date.now()}`, `OA${Date.now() % 10000}`, threeHoursAgo, threeHoursAgo)
    const activeId = Number(activeRes.lastInsertRowid)
    createdProjectIds.push(activeId)

    const archivedRes = db
      .prepare(
        `INSERT INTO projects (name, key, expected_backup_interval_hours, archived_at, created_at, updated_at)
         VALUES (?, ?, 1, ?, ?, ?)`,
      )
      .run(
        `OverdueArchived-${Date.now()}`,
        `OR${Date.now() % 10000}`,
        threeHoursAgo,
        threeHoursAgo,
        threeHoursAgo,
      )
    const archivedId = Number(archivedRes.lastInsertRowid)
    createdProjectIds.push(archivedId)

    await runSchedulerTick(now)
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const payload = JSON.parse(init.body as string) as {
      event: string
      severity: string
      message: string
      project: { id: number; name: string; key: string }
      overdue?: { overdueSince: string }
    }
    expect(payload.event).toBe('backup_overdue')
    expect(payload.severity).toBe('warning')
    expect(payload.project.id).toBe(activeId)
    expect(payload.overdue?.overdueSince).toEqual(expect.any(String))
    expect(payload.message).toContain(payload.project.name)

    const stateRow = db
      .prepare(
        'SELECT last_sent_at FROM backup_alert_state WHERE project_id = ? AND alert_type = ?',
      )
      .get(activeId, 'overdue') as { last_sent_at: string } | undefined
    expect(stateRow?.last_sent_at).toBe(now.toISOString())
  })

  it('suppresses duplicate alerts within cooldown across simulated restarts and emits reminder after cooldown', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    const t0 = new Date('2026-11-25T12:00:00.000Z')
    const threeHoursAgo = new Date(t0.getTime() - 3 * 60 * 60 * 1000).toISOString()

    const projRes = db
      .prepare(
        `INSERT INTO projects (name, key, expected_backup_interval_hours, created_at, updated_at)
         VALUES (?, ?, 1, ?, ?)`,
      )
      .run(`OverdueCooldown-${Date.now()}`, `OC${Date.now() % 10000}`, threeHoursAgo, threeHoursAgo)
    const projectId = Number(projRes.lastInsertRowid)
    createdProjectIds.push(projectId)

    await runSchedulerTick(t0)
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    // Simulate scheduler restart 2 hours later (still within 24h cooldown)
    resetSchedulerState()
    const tWithinCooldown = new Date(t0.getTime() + 2 * 60 * 60 * 1000)
    await runSchedulerTick(tWithinCooldown)
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Advance past 24h cooldown
    resetSchedulerState()
    const tAfterCooldown = new Date(t0.getTime() + 25 * 60 * 60 * 1000)
    await runSchedulerTick(tAfterCooldown)
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    const stateRow = db
      .prepare(
        'SELECT last_sent_at FROM backup_alert_state WHERE project_id = ? AND alert_type = ?',
      )
      .get(projectId, 'overdue') as { last_sent_at: string } | undefined
    expect(stateRow?.last_sent_at).toBe(tAfterCooldown.toISOString())
  })

  it('clears overdue alert state without emitting recovery webhook when project is no longer overdue', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)

    const t0 = new Date('2026-11-25T12:00:00.000Z')
    const threeHoursAgo = new Date(t0.getTime() - 3 * 60 * 60 * 1000).toISOString()

    const projRes = db
      .prepare(
        `INSERT INTO projects (name, key, expected_backup_interval_hours, created_at, updated_at)
         VALUES (?, ?, 1, ?, ?)`,
      )
      .run(`OverdueClear-${Date.now()}`, `OL${Date.now() % 10000}`, threeHoursAgo, threeHoursAgo)
    const projectId = Number(projRes.lastInsertRowid)
    createdProjectIds.push(projectId)

    await runSchedulerTick(t0)
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    // Insert a recent successful backup job so project is no longer overdue
    const t1 = new Date(t0.getTime() + 5 * 60 * 1000)
    const jobTime = t1.toISOString()
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
    ).run(
      `job-recover-${Date.now()}`,
      projectId,
      projectId,
      targetId,
      jobTime,
      jobTime,
      jobTime,
      jobTime,
    )

    await runSchedulerTick(t1)
    await new Promise((r) => setTimeout(r, 20))

    // No recovery webhook emitted
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const stateRow = db
      .prepare('SELECT * FROM backup_alert_state WHERE project_id = ? AND alert_type = ?')
      .get(projectId, 'overdue')
    expect(stateRow).toBeUndefined()
  })
})
