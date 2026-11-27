import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../../db.js'
import { initDatabase } from '../../../db-init-service.js'

vi.mock('./backup-verification.service.js', () => ({
  scheduleVerification: vi.fn().mockResolvedValue([]),
  verifyArtifactOnTarget: vi.fn(),
  verifyBackupFile: vi.fn(),
  getVerificationsForJob: vi.fn(),
}))

vi.mock('./backup-jobs.trigger.js', () => ({
  triggerProjectBackup: vi.fn().mockResolvedValue({ id: 'job-1', status: 'triggered' }),
}))

vi.mock('../alerts/backup-alert-emitters.js', () => ({
  emitBackupJobFailedAlert: vi.fn(),
  emitScheduledTriggerRejectedAlert: vi.fn(),
  emitVerificationFailedAlert: vi.fn(),
  emitBackupOverdueAlert: vi.fn(),
}))

const { scheduleVerification } = await import('./backup-verification.service.js')
const { triggerProjectBackup } = await import('./backup-jobs.trigger.js')
const { emitVerificationFailedAlert } = await import('../alerts/backup-alert-emitters.js')
const { executeBackupSchedulerTick, executeBackupVerificationTick } =
  await import('./backup-scheduler.service.js')

describe('backup-scheduler.service', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(scheduleVerification).mockResolvedValue([])
    vi.mocked(triggerProjectBackup).mockResolvedValue({ id: 'job-1', status: 'triggered' } as never)
  })

  it('runs verification for active projects and excludes archived projects', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const activeName = `sched-active-${Date.now()}`
    const archivedName = `sched-archived-${Date.now()}`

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
      await executeBackupVerificationTick(now)

      expect(scheduleVerification).toHaveBeenCalledWith(activeId)
      expect(scheduleVerification).not.toHaveBeenCalledWith(archivedId)
    } finally {
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(activeId, archivedId)
    }
  })

  it('skips archived and unconfigured projects for backup triggers', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const suffix = Date.now()

    const configuredRes = db
      .prepare(
        `INSERT INTO projects (name, key, url, trigger_token_encrypted, backup_schedule, created_at, updated_at)
         VALUES (?, ?, 'https://example.com/backup', 'enc-token', '* * * * *', ?, ?)`,
      )
      .run(`cfg-${suffix}`, `CFG${suffix}`, nowIso, nowIso)
    const configuredId = Number(configuredRes.lastInsertRowid)

    const noUrlRes = db
      .prepare(
        `INSERT INTO projects (name, key, backup_schedule, created_at, updated_at)
         VALUES (?, ?, '* * * * *', ?, ?)`,
      )
      .run(`nourl-${suffix}`, `NUL${suffix}`, nowIso, nowIso)
    const noUrlId = Number(noUrlRes.lastInsertRowid)

    const archivedRes = db
      .prepare(
        `INSERT INTO projects (name, key, url, trigger_token_encrypted, backup_schedule, archived_at, created_at, updated_at)
         VALUES (?, ?, 'https://example.com/backup', 'enc-token', '* * * * *', ?, ?, ?)`,
      )
      .run(`arch-${suffix}`, `ARC${suffix}`, nowIso, nowIso, nowIso)
    const archivedId = Number(archivedRes.lastInsertRowid)

    try {
      await executeBackupSchedulerTick([now], now)

      expect(triggerProjectBackup).toHaveBeenCalledWith(configuredId, { mode: 'scheduled' })
      expect(triggerProjectBackup).not.toHaveBeenCalledWith(noUrlId, expect.anything())
      expect(triggerProjectBackup).not.toHaveBeenCalledWith(archivedId, expect.anything())
    } finally {
      db.prepare('DELETE FROM projects WHERE id IN (?, ?, ?)').run(
        configuredId,
        noUrlId,
        archivedId,
      )
    }
  })

  it('continues processing other projects when one project has a malformed cron expression', async () => {
    const now = new Date()
    const nowIso = now.toISOString()

    const badRes = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
         VALUES (?, ?, 'not-a-cron', ?, ?)`,
      )
      .run(`sched-bad-${Date.now()}`, `B${Date.now() % 10000}`, nowIso, nowIso)
    const badId = Number(badRes.lastInsertRowid)

    const goodRes = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
         VALUES (?, ?, '* * * * *', ?, ?)`,
      )
      .run(`sched-good-${Date.now()}`, `G${Date.now() % 10000}`, nowIso, nowIso)
    const goodId = Number(goodRes.lastInsertRowid)

    try {
      await expect(executeBackupVerificationTick(now)).resolves.toBeUndefined()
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

    const projRes1 = db
      .prepare(
        `INSERT INTO projects (name, key, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(`sched-sweep-1-${Date.now()}`, `S1${Date.now()}`, nowIso, nowIso)
    const projId1 = Number(projRes1.lastInsertRowid)

    const projRes2 = db
      .prepare(
        `INSERT INTO projects (name, key, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(`sched-sweep-2-${Date.now()}`, `S2${Date.now()}`, nowIso, nowIso)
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
      await executeBackupSchedulerTick([now], now)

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
      vi.mocked(scheduleVerification).mockResolvedValueOnce([
        { backup_job_id: 'job-v1', status: 'failed' },
        { backup_job_id: 'job-v2', status: 'failed' },
      ] as never)

      await executeBackupVerificationTick(now)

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

      await executeBackupVerificationTick(now)
      expect(emitVerificationFailedAlert).not.toHaveBeenCalled()

      vi.mocked(emitVerificationFailedAlert).mockClear()
      vi.mocked(scheduleVerification).mockResolvedValueOnce([])

      await executeBackupVerificationTick(now)
      expect(emitVerificationFailedAlert).not.toHaveBeenCalled()
    } finally {
      db.prepare('DELETE FROM projects WHERE id = ?').run(projId)
    }
  })

  it('executes project tasks with bounded concurrency of 5 and avoids head-of-line blocking', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const projectIds: number[] = []

    for (let i = 0; i < 8; i++) {
      const name = `sched-conc-${Date.now()}-${i}`
      const res = db
        .prepare(
          `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
           VALUES (?, ?, '* * * * *', ?, ?)`,
        )
        .run(name, `C${Date.now() % 10000}${i}`, nowIso, nowIso)
      projectIds.push(Number(res.lastInsertRowid))
    }

    const slowProjectId = projectIds[0]
    let releaseSlow!: () => void
    const slowPromise = new Promise<void>((r) => {
      releaseSlow = r
    })
    let inFlight = 0
    let maxInFlight = 0
    const completedIds: number[] = []

    vi.mocked(scheduleVerification).mockImplementation(async (projectId) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      if (projectId === slowProjectId) {
        await slowPromise
      } else {
        await new Promise((r) => setTimeout(r, 15))
      }
      inFlight--
      completedIds.push(projectId)
      return []
    })

    try {
      const tickPromise = executeBackupVerificationTick(now)

      await vi.waitFor(() => {
        expect(completedIds).toHaveLength(7)
      })
      expect(completedIds).not.toContain(slowProjectId)

      releaseSlow()
      await tickPromise
      expect(maxInFlight).toBeLessThanOrEqual(5)
      expect(maxInFlight).toBeGreaterThan(1)
      expect(scheduleVerification).toHaveBeenCalledTimes(8)
    } finally {
      db.prepare(`DELETE FROM projects WHERE id IN (${projectIds.map(() => '?').join(',')})`).run(
        ...projectIds,
      )
    }
  })

  it('deduplicates per-project backup triggers across catch-up minutes', async () => {
    const t0 = new Date('2026-11-24T10:00:00.000Z')
    const nowIso = t0.toISOString()
    const name = `sched-dedup-${Date.now()}`
    const res = db
      .prepare(
        `INSERT INTO projects (name, key, url, trigger_token_encrypted, backup_schedule, created_at, updated_at)
         VALUES (?, ?, 'https://example.com/backup', 'enc-token', '* * * * *', ?, ?)`,
      )
      .run(name, name, nowIso, nowIso)
    const projectId = Number(res.lastInsertRowid)

    const minutes = [t0, new Date(t0.getTime() + 60_000), new Date(t0.getTime() + 120_000)]

    try {
      await executeBackupSchedulerTick(minutes, minutes[2])
      expect(triggerProjectBackup).toHaveBeenCalledTimes(1)
      expect(triggerProjectBackup).toHaveBeenCalledWith(projectId, { mode: 'scheduled' })
    } finally {
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })
})
