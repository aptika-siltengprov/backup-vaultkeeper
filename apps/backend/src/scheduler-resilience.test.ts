import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db.js'
import { initDatabase } from './db-init-service.js'
import { logger } from './utils/logger.js'
import { resetSchedulerState, runSchedulerTick, runVerificationTick } from './scheduler.js'

vi.mock('./modules/backup/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./modules/backup/index.js')>()
  return {
    ...actual,
    scheduleVerification: vi.fn().mockResolvedValue([]),
    triggerProjectBackup: vi.fn().mockResolvedValue({ id: 'job-1', status: 'triggered' }),
  }
})

const { scheduleVerification, triggerProjectBackup } = await import('./modules/backup/index.js')

describe('scheduler resilience & heartbeat', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    resetSchedulerState()
    db.prepare('DELETE FROM process_heartbeats WHERE process_name = ?').run('scheduler')
    vi.clearAllMocks()
  })

  it('skips overlapping tick with warning log when previous tick is still in-flight', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const name = `sched-overlap-${Date.now()}`
    const res = db
      .prepare(
        `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
         VALUES (?, ?, '* * * * *', ?, ?)`,
      )
      .run(name, name, nowIso, nowIso)
    const projectId = Number(res.lastInsertRowid)

    let releaseFirst!: () => void
    const firstBlocked = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    vi.mocked(scheduleVerification).mockImplementationOnce(async () => {
      await firstBlocked
      return []
    })

    const warnSpy = vi.spyOn(logger, 'warn')

    try {
      const firstTick = runVerificationTick(now)
      // Allow first tick to enter scheduleVerification
      await new Promise((r) => setTimeout(r, 10))

      const secondTick = await runVerificationTick(new Date(now.getTime() + 60_000))
      expect(secondTick).toBe(false)
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('overlap'))

      releaseFirst()
      const firstResult = await firstTick
      expect(firstResult).toBe(true)
    } finally {
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })

  it('executes project tasks with bounded concurrency of 5', async () => {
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

    let inFlight = 0
    let maxInFlight = 0
    vi.mocked(scheduleVerification).mockImplementation(async () => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 15))
      inFlight--
      return []
    })

    try {
      await runVerificationTick(now)
      expect(maxInFlight).toBeLessThanOrEqual(5)
      expect(maxInFlight).toBeGreaterThan(1)
      expect(scheduleVerification).toHaveBeenCalledTimes(8)
    } finally {
      db.prepare(`DELETE FROM projects WHERE id IN (${projectIds.map(() => '?').join(',')})`).run(
        ...projectIds,
      )
    }
  })

  it('does not head-of-line block later projects when one early project is slow', async () => {
    const now = new Date()
    const nowIso = now.toISOString()
    const projectIds: number[] = []

    for (let i = 0; i < 7; i++) {
      const name = `sched-hol-${Date.now()}-${i}`
      const res = db
        .prepare(
          `INSERT INTO projects (name, key, verification_schedule, created_at, updated_at)
           VALUES (?, ?, '* * * * *', ?, ?)`,
        )
        .run(name, `H${Date.now() % 10000}${i}`, nowIso, nowIso)
      projectIds.push(Number(res.lastInsertRowid))
    }

    const slowProjectId = projectIds[0]
    let releaseSlow!: () => void
    const slowPromise = new Promise<void>((r) => {
      releaseSlow = r
    })
    const completedIds: number[] = []

    vi.mocked(scheduleVerification).mockImplementation(async (projectId) => {
      if (projectId === slowProjectId) {
        await slowPromise
      } else {
        await new Promise((r) => setTimeout(r, 5))
      }
      completedIds.push(projectId)
      return []
    })

    try {
      const tickPromise = runVerificationTick(now)

      // Wait until all 6 fast projects (including #6 and #7) finish while #1 is still blocked
      await vi.waitFor(() => {
        expect(completedIds).toHaveLength(6)
      })
      expect(completedIds).not.toContain(slowProjectId)

      releaseSlow()
      await tickPromise
      expect(completedIds).toContain(slowProjectId)
    } finally {
      db.prepare(`DELETE FROM projects WHERE id IN (${projectIds.map(() => '?').join(',')})`).run(
        ...projectIds,
      )
    }
  })

  it('catches up missed minutes sequentially up to a cap of 5 minutes per tick', async () => {
    const t0 = new Date('2026-11-24T10:00:00.000Z')
    const nowIso = t0.toISOString()
    const name = `sched-catchup-${Date.now()}`
    const res = db
      .prepare(
        `INSERT INTO projects (name, key, url, trigger_token_encrypted, backup_schedule, created_at, updated_at)
         VALUES (?, ?, 'https://example.com/backup', 'enc-token', '* * * * *', ?, ?)`,
      )
      .run(name, name, nowIso, nowIso)
    const projectId = Number(res.lastInsertRowid)

    try {
      await runSchedulerTick(t0)
      expect(triggerProjectBackup).toHaveBeenCalledTimes(1)

      vi.mocked(triggerProjectBackup).mockClear()
      // Jump 8 minutes ahead: should cap catch-up at 5 minutes
      const t8 = new Date(t0.getTime() + 8 * 60_000)
      await runSchedulerTick(t8)
      expect(triggerProjectBackup).toHaveBeenCalledTimes(5)
    } finally {
      db.prepare('DELETE FROM projects WHERE id = ?').run(projectId)
    }
  })

  it('upserts scheduler heartbeat row in process_heartbeats at the end of every tick', async () => {
    const now = new Date()
    await runSchedulerTick(now)

    const row = db
      .prepare('SELECT * FROM process_heartbeats WHERE process_name = ?')
      .get('scheduler') as
      | {
          process_name: string
          last_tick_at: string
          last_tick_duration_ms: number
          status: string
          updated_at: string
        }
      | undefined

    expect(row).toBeDefined()
    expect(row?.process_name).toBe('scheduler')
    expect(row?.status).toBe('ok')
    expect(typeof row?.last_tick_duration_ms).toBe('number')
    expect(row?.last_tick_duration_ms).toBeGreaterThanOrEqual(0)
  })
})
