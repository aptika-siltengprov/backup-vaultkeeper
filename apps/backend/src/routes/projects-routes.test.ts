import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import { db } from '../db.js'
import type { Express } from 'express'
import {
  setupAuthenticatedTaskApp,
  clearTaskManagerTables,
} from '../test-utils/task-manager-helpers.js'

describe('Projects API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    ;({ app, sessionCookie } = await setupAuthenticatedTaskApp('projects'))
  })

  beforeEach(() => {
    clearTaskManagerTables()
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated', async () => {
      const getRes = await request(app).get('/api/projects')
      expect(getRes.status).toBe(401)

      const postRes = await request(app).post('/api/projects').send({ name: 'Foo', key: 'FOO' })
      expect(postRes.status).toBe(401)

      const getSingleRes = await request(app).get('/api/projects/1')
      expect(getSingleRes.status).toBe(401)

      const patchRes = await request(app).patch('/api/projects/1').send({ name: 'Bar' })
      expect(patchRes.status).toBe(401)

      const delRes = await request(app).delete('/api/projects/1')
      expect(delRes.status).toBe(401)
    })
  })

  describe('POST /api/projects', () => {
    it('creates project with defaults and custom fields', async () => {
      const res = await request(app).post('/api/projects').set('Cookie', sessionCookie).send({
        name: 'My Vault',
        key: 'VAULT',
      })

      expect(res.status).toBe(201)
      expect(res.body).toMatchObject({
        name: 'My Vault',
        key: 'VAULT',
        emoji: '📦',
        overviewMarkdown: '',
        taskSeq: 0,
        archivedAt: null,
      })
      expect(res.body.id).toBeTypeOf('number')
      expect(res.body.createdAt).toBeDefined()
      expect(res.body.updatedAt).toBeDefined()
    })

    it('rejects invalid project keys with 400', async () => {
      const invalidKeys = ['v', '1ABC', 'TOOLONG1', 'ab', 'TOOL-1', '']
      for (const key of invalidKeys) {
        const res = await request(app).post('/api/projects').set('Cookie', sessionCookie).send({
          name: 'Invalid Key Project',
          key,
        })
        expect(res.status).toBe(400)
      }
    })

    it('rejects duplicate keys with 409', async () => {
      await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'First', key: 'APP' })

      const res = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Duplicate', key: 'APP' })

      expect(res.status).toBe(409)
    })

    it('accepts multi-codepoint ZWJ emojis', async () => {
      const res = await request(app).post('/api/projects').set('Cookie', sessionCookie).send({
        name: 'Family Project',
        key: 'FAM',
        emoji: '👨‍👩‍👧‍👦',
      })

      expect(res.status).toBe(201)
      expect(res.body.emoji).toBe('👨‍👩‍👧‍👦')
    })
  })

  describe('GET /api/projects', () => {
    it('returns projects ordered by creation time and excludes archived unless requested', async () => {
      const p1 = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Project 1', key: 'PONE' })

      const p2 = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Project 2', key: 'PTWO' })

      // Archive p1
      await request(app)
        .patch(`/api/projects/${p1.body.id}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      const activeRes = await request(app).get('/api/projects').set('Cookie', sessionCookie)

      expect(activeRes.status).toBe(200)
      expect(activeRes.body).toHaveLength(1)
      expect(activeRes.body[0].id).toBe(p2.body.id)

      const allRes = await request(app)
        .get('/api/projects?includeArchived=true')
        .set('Cookie', sessionCookie)

      expect(allRes.status).toBe(200)
      expect(allRes.body).toHaveLength(2)
      expect(allRes.body[0].id).toBe(p1.body.id)
      expect(allRes.body[1].id).toBe(p2.body.id)
    })
  })

  describe('GET /api/projects/:projectId', () => {
    it('returns project with active and archived task counts or 404', async () => {
      const notFound = await request(app).get('/api/projects/999').set('Cookie', sessionCookie)
      expect(notFound.status).toBe(404)

      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Count Project', key: 'CP' })

      const projectId = createRes.body.id

      // Seed 1 active task, 1 archived task directly to test task counts
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, position, archived_at, created_at, updated_at)
        VALUES (?, 1, 'Active Task', 'todo', 'none', 'feature', 0, NULL, ?, ?)
      `,
      ).run(projectId, now, now)

      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, position, archived_at, created_at, updated_at)
        VALUES (?, 2, 'Archived Task', 'done', 'none', 'feature', 0, ?, ?, ?)
      `,
      ).run(projectId, now, now, now)

      const res = await request(app).get(`/api/projects/${projectId}`).set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.id).toBe(projectId)
      expect(res.body.activeTaskCount).toBe(1)
      expect(res.body.archivedTaskCount).toBe(1)
    })
  })

  describe('PATCH /api/projects/:projectId', () => {
    it('updates name, emoji, overviewMarkdown, and archived toggle', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Initial', key: 'INIT' })

      const projectId = createRes.body.id

      const patchRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .send({
          name: 'Renamed',
          emoji: '🚀',
          overviewMarkdown: '# New Overview',
          archived: true,
        })

      expect(patchRes.status).toBe(200)
      expect(patchRes.body.name).toBe('Renamed')
      expect(patchRes.body.emoji).toBe('🚀')
      expect(patchRes.body.overviewMarkdown).toBe('# New Overview')
      expect(patchRes.body.archivedAt).not.toBeNull()

      // Unarchive
      const unarchiveRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .send({ archived: false })

      expect(unarchiveRes.status).toBe(200)
      expect(unarchiveRes.body.archivedAt).toBeNull()
    })

    it('rejects attempt to modify key with 400', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Imm', key: 'IMM' })

      const patchRes = await request(app)
        .patch(`/api/projects/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .send({ key: 'NEW' })

      expect(patchRes.status).toBe(400)
    })

    it('rejects field mutations on an archived project with 400 until restored', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Archive Guard', key: 'ARG' })
      const projectId = createRes.body.id

      await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      const mutateRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Mutated While Archived' })
      expect(mutateRes.status).toBe(400)

      const restoreRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .send({ archived: false })
      expect(restoreRes.status).toBe(200)
      expect(restoreRes.body.archivedAt).toBeNull()
    })
  })

  describe('DELETE /api/projects/:projectId', () => {
    it('permanently deletes project, cascades children, and frees key', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'To Delete', key: 'DEL' })

      const projectId = createRes.body.id

      // Add milestone and task
      const now = new Date().toISOString()
      const mRes = db
        .prepare(
          `
        INSERT INTO milestones (project_id, name, state, created_at, updated_at)
        VALUES (?, 'M1', 'open', ?, ?)
      `,
        )
        .run(projectId, now, now)

      db.prepare(
        `
        INSERT INTO tasks (project_id, task_number, title, status, priority, type, milestone_id, position, created_at, updated_at)
        VALUES (?, 1, 'T1', 'todo', 'none', 'feature', ?, 0, ?, ?)
      `,
      ).run(projectId, mRes.lastInsertRowid, now, now)

      const delRes = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)

      expect(delRes.status).toBe(204)

      // Project is gone
      const getRes = await request(app)
        .get(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      expect(getRes.status).toBe(404)

      // Tasks and milestones cascaded
      const tasksCount = db
        .prepare('SELECT COUNT(*) as count FROM tasks WHERE project_id = ?')
        .get(projectId) as { count: number }
      expect(tasksCount.count).toBe(0)

      const milestonesCount = db
        .prepare('SELECT COUNT(*) as count FROM milestones WHERE project_id = ?')
        .get(projectId) as { count: number }
      expect(milestonesCount.count).toBe(0)

      // Key DEL is now reusable
      const reuseRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Recreated DEL', key: 'DEL' })

      expect(reuseRes.status).toBe(201)
    })
  })
})
