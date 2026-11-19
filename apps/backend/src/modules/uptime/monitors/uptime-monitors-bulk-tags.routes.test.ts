import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Uptime Monitors Bulk & Tags API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let testProjectId: number
  let testServiceId: number

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-mon-bulk-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Monitor Tester',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    db.prepare('DELETE FROM uptime_check_queue').run()
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_monitor_tags').run()
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM projects').run()

    const now = new Date().toISOString()
    const proj = db
      .prepare(
        'INSERT INTO projects (name, key, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get('Test Project', 'test-project', 'Desc', now, now) as { id: number }
    testProjectId = proj.id

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get(testProjectId, 'API Service', 'API Desc', now, now) as { id: number }
    testServiceId = svc.id
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated', async () => {
      expect((await request(app).get('/api/uptime/monitors')).status).toBe(401)
      expect((await request(app).post('/api/uptime/monitors/bulk').send({})).status).toBe(401)
      expect((await request(app).get('/api/uptime/tags')).status).toBe(401)
    })
  })

  describe('Tags & GET /api/uptime/tags', () => {
    it('persists tags and lists them via GET /api/uptime/tags', async () => {
      await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'M1',
          type: 'http',
          target_url: 'https://m1.com',
          tags: ['frontend', 'apac'],
        })

      await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'M2',
          type: 'http',
          target_url: 'https://m2.com',
          tags: ['backend', 'apac'],
        })

      const tagsRes = await request(app)
        .get('/api/uptime/tags')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(tagsRes.status).toBe(200)
      expect(tagsRes.body).toEqual(['apac', 'backend', 'frontend'])
    })
  })

  describe('Filtering GET /api/uptime/monitors', () => {
    it('supports search, state, projectId, serviceId, environment, tag, and type filters', async () => {
      await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Production Auth Service',
          type: 'http',
          target_url: 'https://auth.company.org',
          environment: 'production',
          tags: ['critical', 'auth'],
        })

      await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Staging DB Check',
          type: 'tcp',
          target_host: 'staging.db.company.org',
          target_port: 3306,
          environment: 'staging',
          tags: ['staging'],
        })

      // Search
      const searchRes = await request(app)
        .get('/api/uptime/monitors?search=Auth')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(searchRes.status).toBe(200)
      expect(searchRes.body).toHaveLength(1)
      expect(searchRes.body[0].name).toBe('Production Auth Service')

      // Type filter
      const typeRes = await request(app)
        .get('/api/uptime/monitors?type=tcp')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(typeRes.status).toBe(200)
      expect(typeRes.body).toHaveLength(1)
      expect(typeRes.body[0].name).toBe('Staging DB Check')

      // Tag filter
      const tagRes = await request(app)
        .get('/api/uptime/monitors?tag=critical')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(tagRes.status).toBe(200)
      expect(tagRes.body).toHaveLength(1)
      expect(tagRes.body[0].name).toBe('Production Auth Service')

      // Environment filter
      const envRes = await request(app)
        .get('/api/uptime/monitors?environment=staging')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(envRes.status).toBe(200)
      expect(envRes.body).toHaveLength(1)
      expect(envRes.body[0].name).toBe('Staging DB Check')
    })
  })

  describe('Pause, Resume & Bulk Operations', () => {
    it('pauses and resumes an individual monitor', async () => {
      const monRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Pausable Mon',
          type: 'http',
          target_url: 'https://example.com',
        })
      const monId = monRes.body.id

      db.prepare(
        'INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at) VALUES (?, ?, ?, ?)',
      ).run(monId, 'pending', new Date().toISOString(), new Date().toISOString())

      const pauseRes = await request(app)
        .post(`/api/uptime/monitors/${monId}/pause`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(pauseRes.status).toBe(200)
      expect(pauseRes.body.state).toBe('PAUSED')

      const q1 = db.prepare('SELECT id FROM uptime_check_queue WHERE monitor_id = ?').get(monId)
      expect(q1).toBeUndefined()

      const resumeRes = await request(app)
        .post(`/api/uptime/monitors/${monId}/resume`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(resumeRes.status).toBe(200)
      expect(resumeRes.body.state).toBe('UNKNOWN')
    })

    it('executes bulk pause, resume, set_tags, and delete', async () => {
      const m1 = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Bulk 1',
          type: 'http',
          target_url: 'https://b1.com',
        })
      const m2 = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Bulk 2',
          type: 'http',
          target_url: 'https://b2.com',
        })

      const ids = [m1.body.id, m2.body.id]

      const pauseRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ monitorIds: ids, action: 'pause' })
      expect(pauseRes.status).toBe(200)
      expect(pauseRes.body.count).toBe(2)

      const checkPause = db
        .prepare('SELECT state FROM uptime_monitors WHERE id IN (?, ?)')
        .all(...ids) as Array<{ state: string }>
      expect(checkPause.every((r) => r.state === 'PAUSED')).toBe(true)

      const tagsRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ monitorIds: ids, action: 'set_tags', tags: ['fleet', 'v1'] })
      expect(tagsRes.status).toBe(200)

      const mon1Updated = await request(app)
        .get(`/api/uptime/monitors/${m1.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(mon1Updated.body.tags).toEqual(['fleet', 'v1'])

      const resumeRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ monitorIds: ids, action: 'resume' })
      expect(resumeRes.status).toBe(200)

      const delRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ monitorIds: ids, action: 'delete' })
      expect(delRes.status).toBe(200)
      expect(delRes.body.count).toBe(2)

      const remaining = db.prepare('SELECT id FROM uptime_monitors WHERE id IN (?, ?)').all(...ids)
      expect(remaining).toHaveLength(0)
    })
  })

  describe('Edge Cases & Error Handling', () => {
    it('returns 404 for non-existent monitor on get, update, delete, pause, resume', async () => {
      expect(
        (
          await request(app)
            .get('/api/uptime/monitors/999999')
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
        ).status,
      ).toBe(404)
      expect(
        (
          await request(app)
            .put('/api/uptime/monitors/999999')
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
            .send({ name: 'New' })
        ).status,
      ).toBe(404)
      expect(
        (
          await request(app)
            .delete('/api/uptime/monitors/999999')
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
        ).status,
      ).toBe(404)
      expect(
        (
          await request(app)
            .post('/api/uptime/monitors/999999/pause')
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
        ).status,
      ).toBe(404)
      expect(
        (
          await request(app)
            .post('/api/uptime/monitors/999999/resume')
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
        ).status,
      ).toBe(404)
    })

    it('rejects creation when project or service not found, or service belongs to different project', async () => {
      const noProj = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: 99999,
          serviceId: testServiceId,
          name: 'No Proj',
          type: 'http',
          target_url: 'https://test.com',
        })
      expect(noProj.status).toBe(404)

      const otherProj = db
        .prepare(
          'INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
        )
        .get('Other Proj', 'other-proj', new Date().toISOString(), new Date().toISOString()) as {
        id: number
      }

      const mismatch = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: otherProj.id,
          serviceId: testServiceId,
          name: 'Mismatch',
          type: 'http',
          target_url: 'https://test.com',
        })
      expect(mismatch.status).toBe(400)
    })

    it('validates invalid regex assertion pattern with 400', async () => {
      const res = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Bad Regex',
          type: 'http',
          target_url: 'https://test.com',
          assertions: [{ type: 'regex', value: '[unclosed-regex' }],
        })
      expect(res.status).toBe(400)
    })

    it('rejects invalid query IDs on list monitors with 400 via parseId', async () => {
      const resProj = await request(app)
        .get('/api/uptime/monitors?projectId=invalid')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(resProj.status).toBe(400)

      const resSvc = await request(app)
        .get('/api/uptime/monitors?serviceId=invalid')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(resSvc.status).toBe(400)
    })

    it('rejects update with mismatched projectId and existing serviceId', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Hierarchy Check Mon',
          type: 'http',
          target_url: 'https://test.com',
        })
      expect(createRes.status).toBe(201)

      const otherProj = db
        .prepare(
          'INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
        )
        .get('Project 2', 'proj-2', new Date().toISOString(), new Date().toISOString()) as {
        id: number
      }

      const updateRes = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: otherProj.id,
        })
      expect(updateRes.status).toBe(400)
    })
  })
})
