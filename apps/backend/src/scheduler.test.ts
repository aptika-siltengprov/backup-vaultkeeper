import { beforeAll, describe, expect, it, vi } from 'vitest'
import { db } from './db.js'
import { initDatabase } from './db-init-service.js'
import { executeTick, executeVerificationTick } from './scheduler.js'

vi.mock('./modules/backup/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./modules/backup/index.js')>()
  return {
    ...actual,
    scheduleVerification: vi.fn().mockResolvedValue([]),
    emitVerificationFailedAlert: vi.fn(),
  }
})

const { scheduleVerification, emitVerificationFailedAlert } =
  await import('./modules/backup/index.js')

describe('scheduler executeTick', () => {
  beforeAll(() => {
    initDatabase()
  })

  it('runs scheduleVerification for active projects and excludes archived projects', async () => {
    const now = new Date()
    const activeName = `sched-active-${Date.now()}`
    const archivedName = `sched-archived-${Date.now()}`

    const nowIso = now.toISOString()
    const activeRes = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
         VALUES (?, ?, '* * * * *', ?, ?)`,
      )
      .run(activeName, activeName, nowIso, nowIso)
    const activeId = Number(activeRes.lastInsertRowid)

    const archivedRes = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, archived_at, created_at, updated_at)
         VALUES (?, ?, '* * * * *', ?, ?, ?)`,
      )
      .run(archivedName, archivedName, nowIso, nowIso, nowIso)
    const archivedId = Number(archivedRes.lastInsertRowid)

    try {
      await executeVerificationTick(now)

      expect(scheduleVerification).toHaveBeenCalledWith(activeId)
      expect(scheduleVerification).not.toHaveBeenCalledWith(archivedId)
    } finally {
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(activeId, archivedId)
    }
  })

  it('continues processing other projects when one project has a malformed cron expression', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const badName = `sched-bad-${Date.now()}`
    const goodName = `sched-good-${Date.now()}`

    const badRes = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
         VALUES (?, ?, 'not-a-cron', ?, ?)`,
      )
      .run(badName, `B${Date.now() % 10000}`, nowIso, nowIso)
    const badId = Number(badRes.lastInsertRowid)

    const goodRes = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
         VALUES (?, ?, '* * * * *', ?, ?)`,
      )
      .run(goodName, `G${Date.now() % 10000}`, nowIso, nowIso)
    const goodId = Number(goodRes.lastInsertRowid)

    try {
      await expect(executeVerificationTick(now)).resolves.toBeUndefined()
      expect(scheduleVerification).toHaveBeenCalledWith(goodId)
      expect(scheduleVerification).not.toHaveBeenCalledWith(badId)
    } finally {
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(badId, goodId)
    }
  })

  it('sweeps expired triggered and in_progress jobs to failed on tick', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const pastIso = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString()
    const projName1 = `sched-sweep-1-${Date.now()}`
    const projName2 = `sched-sweep-2-${Date.now()}`

    const projRes1 = db
      .prepare(
        `INSERT INTO projects (name, key, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(projName1, projName1, nowIso, nowIso)
    const projId1 = Number(projRes1.lastInsertRowid)

    const projRes2 = db
      .prepare(
        `INSERT INTO projects (name, key, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(projName2, projName2, nowIso, nowIso)
    const projId2 = Number(projRes2.lastInsertRowid)

    const targetRes = db
      .prepare(
        `INSERT INTO storage_targets (name, type, created_at, updated_at)
         VALUES (?, 'local', ?, ?)`,
      )
      .run(`sched-target-${Date.now()}`, nowIso, nowIso)
    const targetId = Number(targetRes.lastInsertRowid)

    const trigJobId = `job-trig-${Date.now()}`
    const progJobId = `job-prog-${Date.now()}`

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, created_at, updated_at)
       VALUES (?, ?, ?, 'triggered', 'manual', ?, ?, ?)`,
    ).run(trigJobId, projId1, targetId, pastIso, pastIso, pastIso)

    db.prepare(
      `INSERT INTO backup_jobs (id, project_id, storage_target_id, status, triggered_by, triggered_at, started_at, lease_expires_at, created_at, updated_at)
       VALUES (?, ?, ?, 'in_progress', 'manual', ?, ?, ?, ?, ?)`,
    ).run(progJobId, projId2, targetId, pastIso, pastIso, pastIso, pastIso, pastIso)

    try {
      await executeTick(now)

      const trigRow = db
        .prepare('SELECT status, error_message, failure_reason FROM backup_jobs WHERE id = ?')
        .get(trigJobId) as {
        status: string
        error_message: string | null
        failure_reason: string | null
      }
      const progRow = db
        .prepare('SELECT status, error_message, failure_reason FROM backup_jobs WHERE id = ?')
        .get(progJobId) as {
        status: string
        error_message: string | null
        failure_reason: string | null
      }

      expect(trigRow.status).toBe('failed')
      expect(trigRow.error_message).toBe('Job timed out')
      expect(trigRow.failure_reason).toBe('startup_timeout')
      expect(progRow.status).toBe('failed')
      expect(progRow.error_message).toBe('Job lease expired')
      expect(progRow.failure_reason).toBe('lease_expired')
    } finally {
      db.prepare('DELETE FROM backup_jobs WHERE id IN (?, ?)').run(trigJobId, progJobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(projId1, projId2)
    }
  })

  it('emits verification_failed only when scheduled verification checks >=1 job and all fail', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const key = `sched-verify-${Date.now()}`
    const projRes = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
         VALUES (?, ?, '* * * * *', ?, ?)`,
      )
      .run(key, key, nowIso, nowIso)
    const projId = Number(projRes.lastInsertRowid)

    try {
      vi.mocked(emitVerificationFailedAlert).mockClear()
      vi.mocked(scheduleVerification).mockResolvedValueOnce([
        { backup_job_id: 'job-v1', status: 'failed' },
        { backup_job_id: 'job-v2', status: 'failed' },
      ] as never)

      await executeVerificationTick(now)

      expect(emitVerificationFailedAlert).toHaveBeenCalledTimes(1)
      expect(emitVerificationFailedAlert).toHaveBeenCalledWith({
        project: { id: projId, name: key, key },
        totalChecked: 2,
        failedCount: 2,
        passedCount: 0,
        triggerSource: 'scheduled',
        jobIds: ['job-v1', 'job-v2'],
      })

      vi.mocked(emitVerificationFailedAlert).mockClear()
      vi.mocked(scheduleVerification).mockResolvedValueOnce([
        { backup_job_id: 'job-v3', status: 'passed' },
        { backup_job_id: 'job-v4', status: 'failed' },
      ] as never)

      await executeVerificationTick(now)
      expect(emitVerificationFailedAlert).not.toHaveBeenCalled()

      vi.mocked(emitVerificationFailedAlert).mockClear()
      vi.mocked(scheduleVerification).mockResolvedValueOnce([])

      await executeVerificationTick(now)
      expect(emitVerificationFailedAlert).not.toHaveBeenCalled()
    } finally {
      db.prepare('DELETE FROM projects WHERE id = ?').run(projId)
    }
  })
})
