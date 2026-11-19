import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../db.js'
import {
  setupAuthenticatedTaskApp,
  clearTaskManagerTables,
} from '../test-utils/task-manager-helpers.js'

describe('Task Labels API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    ;({ app, sessionCookie } = await setupAuthenticatedTaskApp('task-labels'))
  })

  beforeEach(() => {
    clearTaskManagerTables()
    db.prepare('DELETE FROM task_labels').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated across all task-label endpoints', async () => {
      expect((await request(app).get('/api/task-labels')).status).toBe(401)
      expect((await request(app).post('/api/task-labels').send({ name: 'Bug' })).status).toBe(401)
      expect((await request(app).patch('/api/task-labels/1').send({ name: 'X' })).status).toBe(401)
      expect((await request(app).delete('/api/task-labels/1')).status).toBe(401)
    })
  })

  describe('GET & POST /api/task-labels', () => {
    it('creates labels with trimmed name, auto-cycling palette when color omitted, and lists alphabetically', async () => {
      const r1 = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: '  Zebra  ' })
      expect(r1.status).toBe(201)
      expect(r1.body).toMatchObject({
        name: 'Zebra',
        color: 'gray',
      })

      const r2 = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'alpha' })
      expect(r2.status).toBe(201)
      expect(r2.body).toMatchObject({
        name: 'alpha',
        color: 'brown',
      })

      const r3 = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Middle', color: 'purple' })
      expect(r3.status).toBe(201)
      expect(r3.body).toMatchObject({
        name: 'Middle',
        color: 'purple',
      })

      const listRes = await request(app)
        .get('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(listRes.status).toBe(200)
      const labels: Array<{ name: string }> = listRes.body
      expect(labels.map((l) => l.name)).toEqual(['alpha', 'Middle', 'Zebra'])
    })

    it('returns existing label idempotently on case-insensitive name match', async () => {
      const created = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Backend', color: 'blue' })
      expect(created.status).toBe(201)

      const duplicate = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: '  backend  ', color: 'red' })
      expect(duplicate.status).toBe(200)
      expect(duplicate.body).toEqual(created.body)

      const listRes = await request(app)
        .get('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(listRes.body).toHaveLength(1)
    })

    it('rejects empty name or invalid color with 400', async () => {
      const emptyRes = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: '   ' })
      expect(emptyRes.status).toBe(400)

      const badColorRes = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Valid', color: 'cyan' })
      expect(badColorRes.status).toBe(400)
    })
  })

  describe('PATCH /api/task-labels/:labelId', () => {
    it('updates name and color, enforces case-insensitive uniqueness with 409', async () => {
      const l1 = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Frontend', color: 'blue' })
      const l2 = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Backend', color: 'green' })

      const collision = await request(app)
        .patch(`/api/task-labels/${l2.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'frontend' })
      expect(collision.status).toBe(409)

      const updated = await request(app)
        .patch(`/api/task-labels/${l2.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: '  backend-api  ', color: 'orange' })
      expect(updated.status).toBe(200)
      expect(updated.body).toMatchObject({
        id: l2.body.id,
        name: 'backend-api',
        color: 'orange',
      })

      // Same label casing change allowed
      const recase = await request(app)
        .patch(`/api/task-labels/${l1.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'FRONTEND' })
      expect(recase.status).toBe(200)
      expect(recase.body.name).toBe('FRONTEND')
    })

    it('returns 404 for unknown labelId', async () => {
      const res = await request(app)
        .patch('/api/task-labels/9999')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ color: 'red' })
      expect(res.status).toBe(404)
    })
  })

  describe('DELETE /api/task-labels/:labelId', () => {
    it('deletes the label and removes assignments from tasks without deleting the tasks', async () => {
      const labelRes = await request(app)
        .post('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Urgent', color: 'red' })
      const labelId = labelRes.body.id

      const projRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Test Proj', key: 'TP' })
      const projectId = projRes.body.id

      const taskRes = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Labeled task', labelIds: [labelId] })
      expect(taskRes.status).toBe(201)
      expect(taskRes.body.labels).toHaveLength(1)

      const delRes = await request(app)
        .delete(`/api/task-labels/${labelId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(delRes.status).toBe(204)

      const taskAfter = await request(app)
        .get(`/api/tasks/${taskRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(taskAfter.status).toBe(200)
      expect(taskAfter.body.labels).toEqual([])

      const labelsAfter = await request(app)
        .get('/api/task-labels')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(labelsAfter.body).toEqual([])
    })

    it('returns 404 when deleting unknown labelId', async () => {
      const res = await request(app)
        .delete('/api/task-labels/9999')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(res.status).toBe(404)
    })
  })
})
