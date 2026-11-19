import { beforeAll, describe, expect, it, vi } from 'vitest'
import { db } from './db.js'
import { initDatabase } from './db-init-service.js'
import { executeTick } from './scheduler.js'

vi.mock('./modules/backup/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./modules/backup/index.js')>()
  return {
    ...actual,
    scheduleVerification: vi.fn().mockResolvedValue([]),
  }
})

const { scheduleVerification } = await import('./modules/backup/index.js')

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
      await executeTick(now)

      expect(scheduleVerification).toHaveBeenCalledWith(activeId)
      expect(scheduleVerification).not.toHaveBeenCalledWith(archivedId)
    } finally {
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(activeId, archivedId)
    }
  })
})
