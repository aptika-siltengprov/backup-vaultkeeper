import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../db.js'
import {
  setupAuthenticatedTaskApp,
  clearTaskManagerTables,
} from '../test-utils/task-manager-helpers.js'

describe('Milestones API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let activeProjectId: number
  let archivedProjectId: number

  beforeAll(async () => {
    ;({ app, sessionCookie } = await setupAuthenticatedTaskApp('milestones'))
  })

  beforeEach(() => {
    clearTaskManagerTables()
    const now = new Date().toISOString()
    const p1 = db
      .prepare(
        `
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES ('Active Project', 'ACT', '📦', '', 0, NULL, ?, ?)
    `,
      )
      .run(now, now)
    activeProjectId = Number(p1.lastInsertRowid)

    const p2 = db
      .prepare(
        `
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES ('Archived Project', 'ARC', '📦', '', 0, ?, ?, ?)
    `,
      )
      .run(now, now, now)
    archivedProjectId = Number(p2.lastInsertRowid)
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated', async () => {
      const getRes = await request(app).get(`/api/projects/${activeProjectId}/milestones`)
      expect(getRes.status).toBe(401)

      const postRes = await request(app)
        .post(`/api/projects/${activeProjectId}/milestones`)
        .send({ name: 'v1.0' })
      expect(postRes.status).toBe(401)

      const patchRes = await request(app).patch('/api/milestones/1').send({ name: 'v1.1' })
      expect(patchRes.status).toBe(401)

      const delRes = await request(app).delete('/api/milestones/1')
      expect(delRes.status).toBe(401)
    })
  })

  describe('POST /api/projects/:projectId/milestones', () => {
    it('creates milestone for active project', async () => {
      const res = await request(app)
        .post(`/api/projects/${activeProjectId}/milestones`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'v1.0 Milestone',
          targetDate: '2026-12-01',
        })

      expect(res.status).toBe(201)
      expect(res.body).toMatchObject({
        projectId: activeProjectId,
        name: 'v1.0 Milestone',
        targetDate: '2026-12-01',
        state: 'open',
      })
      expect(res.body.id).toBeTypeOf('number')
    })

    it('rejects milestone creation when parent project is archived with 400', async () => {
      const res = await request(app)
        .post(`/api/projects/${archivedProjectId}/milestones`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Blocked Milestone',
        })

      expect(res.status).toBe(400)
    })

    it('rejects invalid targetDate format or non-existent calendar date with 400', async () => {
      for (const badDate of ['invalid-date', '2026-02-31', '2026-13-01']) {
        const res = await request(app)
          .post(`/api/projects/${activeProjectId}/milestones`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({
            name: 'Bad Date',
            targetDate: badDate,
          })

        expect(res.status).toBe(400)
      }
    })
  })

  describe('GET /api/projects/:projectId/milestones', () => {
    it('returns milestones open before closed, then target_date ASC NULLS LAST with task counts', async () => {
      const now = new Date().toISOString()
      // Insert 3 milestones:
      // m1: closed, target_date = '2026-10-01'
      const m1 = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Closed M1', '2026-10-01', 'closed', ?, ?)
      `,
        )
        .run(activeProjectId, now, now)

      // m2: open, target_date = NULL
      const m2 = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Open No Date', NULL, 'open', ?, ?)
      `,
        )
        .run(activeProjectId, now, now)

      // m3: open, target_date = '2026-11-01'
      const m3 = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Open With Date', '2026-11-01', 'open', ?, ?)
      `,
        )
        .run(activeProjectId, now, now)

      // Seed tasks for m3: 1 done, 2 todo (one active, one archived)
      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, archived_at, created_at, updated_at)
        VALUES (?, 1, 'Task Done', 'done', 'none', 'feature', ?, 0, NULL, ?, ?)
      `,
      ).run(activeProjectId, m3.lastInsertRowid, now, now)

      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, archived_at, created_at, updated_at)
        VALUES (?, 2, 'Task Todo Unarchived', 'todo', 'none', 'feature', ?, 1, NULL, ?, ?)
      `,
      ).run(activeProjectId, m3.lastInsertRowid, now, now)

      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, archived_at, created_at, updated_at)
        VALUES (?, 3, 'Task Todo Archived', 'todo', 'none', 'feature', ?, 2, ?, ?, ?)
      `,
      ).run(activeProjectId, m3.lastInsertRowid, now, now, now)

      const res = await request(app)
        .get(`/api/projects/${activeProjectId}/milestones`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(3)

      // Order: open with target date (m3), open null target date (m2), closed (m1)
      expect(res.body[0].id).toBe(Number(m3.lastInsertRowid))
      expect(res.body[0].totalTaskCount).toBe(2) // only unarchived tasks counted
      expect(res.body[0].unfinishedTaskCount).toBe(1) // only unarchived non-done task

      expect(res.body[1].id).toBe(Number(m2.lastInsertRowid))
      expect(res.body[1].totalTaskCount).toBe(0)
      expect(res.body[1].unfinishedTaskCount).toBe(0)

      expect(res.body[2].id).toBe(Number(m1.lastInsertRowid))
    })
  })

  describe('PATCH /api/milestones/:milestoneId', () => {
    it('updates name and targetDate', async () => {
      const now = new Date().toISOString()
      const m = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Original', NULL, 'open', ?, ?)
      `,
        )
        .run(activeProjectId, now, now)
      const milestoneId = Number(m.lastInsertRowid)

      const res = await request(app)
        .patch(`/api/milestones/${milestoneId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Updated Name',
          targetDate: '2026-11-20',
        })

      expect(res.status).toBe(200)
      expect(res.body.name).toBe('Updated Name')
      expect(res.body.targetDate).toBe('2026-11-20')
      expect(res.body.state).toBe('open')
    })

    it('returns 409 Conflict with unfinishedTaskCount when closing milestone with unfinished tasks and no force', async () => {
      const now = new Date().toISOString()
      const m = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Milestone 1', NULL, 'open', ?, ?)
      `,
        )
        .run(activeProjectId, now, now)
      const milestoneId = Number(m.lastInsertRowid)

      // Add 2 unfinished unarchived tasks and 1 done task
      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, created_at, updated_at)
        VALUES (?, 1, 'Incomplete 1', 'in_progress', 'none', 'feature', ?, 0, ?, ?)
      `,
      ).run(activeProjectId, milestoneId, now, now)
      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, created_at, updated_at)
        VALUES (?, 2, 'Incomplete 2', 'testing', 'none', 'feature', ?, 1, ?, ?)
      `,
      ).run(activeProjectId, milestoneId, now, now)
      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, created_at, updated_at)
        VALUES (?, 3, 'Complete', 'done', 'none', 'feature', ?, 2, ?, ?)
      `,
      ).run(activeProjectId, milestoneId, now, now)

      const conflictRes = await request(app)
        .patch(`/api/milestones/${milestoneId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ state: 'closed' })

      expect(conflictRes.status).toBe(409)
      expect(conflictRes.body.unfinishedTaskCount).toBe(2)

      // State remains open
      const checkRes = await request(app)
        .get(`/api/projects/${activeProjectId}/milestones`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      const milestoneList = checkRes.body as Array<{ id: number; state: string }>
      const targetMilestone = milestoneList.find((item) => item.id === milestoneId)
      expect(targetMilestone?.state).toBe('open')

      // With force: true, closing succeeds and leaves tasks intact
      const forceRes = await request(app)
        .patch(`/api/milestones/${milestoneId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ state: 'closed', force: true })

      expect(forceRes.status).toBe(200)
      expect(forceRes.body.state).toBe('closed')

      // Tasks still belong to milestone
      const tasks = db
        .prepare('SELECT milestone_id FROM tasks WHERE milestone_id = ?')
        .all(milestoneId)
      expect(tasks).toHaveLength(3)
    })

    it('allows reopening a closed milestone without conflict check', async () => {
      const now = new Date().toISOString()
      const m = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Closed Milestone', NULL, 'closed', ?, ?)
      `,
        )
        .run(activeProjectId, now, now)
      const milestoneId = Number(m.lastInsertRowid)

      const res = await request(app)
        .patch(`/api/milestones/${milestoneId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ state: 'open' })

      expect(res.status).toBe(200)
      expect(res.body.state).toBe('open')
    })
  })

  describe('DELETE /api/milestones/:milestoneId', () => {
    it('deletes milestone and clears milestone_id to NULL on assigned tasks', async () => {
      const now = new Date().toISOString()
      const m = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Delete Me', NULL, 'open', ?, ?)
      `,
        )
        .run(activeProjectId, now, now)
      const milestoneId = Number(m.lastInsertRowid)

      const t = db
        .prepare(
          `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, created_at, updated_at)
        VALUES (?, 1, 'Assigned Task', 'todo', 'none', 'feature', ?, 0, ?, ?)
      `,
        )
        .run(activeProjectId, milestoneId, now, now)
      const taskId = Number(t.lastInsertRowid)

      const delRes = await request(app)
        .delete(`/api/milestones/${milestoneId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(delRes.status).toBe(204)

      // Milestone deleted
      const mCheck = db.prepare('SELECT id FROM milestones WHERE id = ?').get(milestoneId)
      expect(mCheck).toBeUndefined()

      // Task still exists with milestone_id = NULL
      const taskRow = db.prepare('SELECT id, milestone_id FROM tasks WHERE id = ?').get(taskId) as {
        id: number
        milestone_id: number | null
      }
      expect(taskRow).toBeDefined()
      expect(taskRow.milestone_id).toBeNull()
    })

    it('rejects milestone deletion when parent project is archived with 400', async () => {
      const now = new Date().toISOString()
      const m = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at)
        VALUES (?, 'Archived Project Milestone', NULL, 'open', ?, ?)
      `,
        )
        .run(archivedProjectId, now, now)
      const milestoneId = Number(m.lastInsertRowid)

      const delRes = await request(app)
        .delete(`/api/milestones/${milestoneId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(delRes.status).toBe(400)

      const mCheck = db.prepare('SELECT id FROM milestones WHERE id = ?').get(milestoneId)
      expect(mCheck).toBeDefined()
    })
  })
})
