import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Uptime Projects API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-projects-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Uptime User',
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
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM projects').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 for uptime project endpoints when unauthenticated', async () => {
      expect((await request(app).get('/api/uptime/projects')).status).toBe(401)
      expect((await request(app).get('/api/uptime/projects/1')).status).toBe(401)
    })
  })

  describe('GET /api/uptime/projects & GET /api/uptime/projects/:projectId', () => {
    it('reads active projects from shared projects table with tags, services, counts, and health_state', async () => {
      const activeRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Core Platform',
          key: 'CORE',
          description: 'Main production platform',
          tags: ['prod', 'critical'],
        })
      expect(activeRes.status).toBe(201)
      const activeId = activeRes.body.id as number

      const archivedRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Old Platform',
          key: 'OLD',
        })
      expect(archivedRes.status).toBe(201)
      const archivedId = archivedRes.body.id as number

      await request(app)
        .put(`/api/projects/${archivedId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })

      const svcRes = await request(app)
        .post(`/api/uptime/projects/${activeId}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Auth API', description: 'Auth service' })
      expect(svcRes.status).toBe(201)
      const serviceId = svcRes.body.id as number

      const now = new Date().toISOString()
      db.prepare(
        `INSERT INTO uptime_monitors (project_id, service_id, name, type, state, critical, target_url, created_at, updated_at)
         VALUES (?, ?, 'Login', 'http', 'DOWN', 1, 'https://example.com', ?, ?)`,
      ).run(activeId, serviceId, now, now)
      db.prepare(
        `INSERT INTO uptime_monitors (project_id, service_id, name, type, state, critical, target_url, created_at, updated_at)
         VALUES (?, ?, 'Docs', 'http', 'UP', 0, 'https://example.com/docs', ?, ?)`,
      ).run(activeId, serviceId, now, now)

      const listRes = await request(app)
        .get('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(listRes.status).toBe(200)
      expect(listRes.body).toHaveLength(1)
      expect(listRes.body[0]).toMatchObject({
        id: activeId,
        name: 'Core Platform',
        key: 'CORE',
        description: 'Main production platform',
        logo_url: null,
        tags: ['critical', 'prod'],
        services_count: 1,
        monitors_count: 2,
        health_state: 'DOWN',
      })
      expect(listRes.body[0].services).toHaveLength(1)
      expect(listRes.body[0].services[0]).toMatchObject({
        id: serviceId,
        name: 'Auth API',
        health_state: 'DOWN',
      })

      const detailRes = await request(app)
        .get(`/api/uptime/projects/${activeId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(detailRes.status).toBe(200)
      expect(detailRes.body).toMatchObject({
        id: activeId,
        name: 'Core Platform',
        key: 'CORE',
        tags: ['critical', 'prod'],
        services_count: 1,
        monitors_count: 2,
        health_state: 'DOWN',
      })
      expect(detailRes.body.services).toHaveLength(1)

      const archivedGetRes = await request(app)
        .get(`/api/uptime/projects/${archivedId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(archivedGetRes.status).toBe(404)
    })

    it('rejects service and monitor mutations on archived projects with 400 and cascades permanent delete', async () => {
      const projRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Cascade Proj', key: 'CASC', tags: ['shared-tag'] })
      const projectId = projRes.body.id as number

      const svcRes = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'API' })
      const serviceId = svcRes.body.id as number

      const monRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          project_id: projectId,
          service_id: serviceId,
          name: 'Health',
          type: 'http',
          target_url: 'https://example.com',
          tags: ['monitor-tag'],
        })
      expect(monRes.status).toBe(201)
      const monitorId = monRes.body.id as number

      // Unified tags endpoint
      const tagsRes = await request(app)
        .get('/api/uptime/tags')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(tagsRes.status).toBe(200)
      expect(tagsRes.body).toEqual(expect.arrayContaining(['shared-tag', 'monitor-tag']))

      // Archive project
      await request(app)
        .put(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })

      // Service mutations rejected
      const createSvcArchived = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'New Svc' })
      expect(createSvcArchived.status).toBe(400)
      expect(createSvcArchived.body.message).toBe(
        'Cannot modify an archived project until it is restored',
      )

      const updateSvcArchived = await request(app)
        .put(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Updated' })
      expect(updateSvcArchived.status).toBe(400)

      const delSvcArchived = await request(app)
        .delete(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(delSvcArchived.status).toBe(400)

      // Monitor mutations rejected
      const createMonArchived = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          project_id: projectId,
          service_id: serviceId,
          name: 'New Mon',
          type: 'http',
          target_url: 'https://example.com',
        })
      expect(createMonArchived.status).toBe(400)

      const updateMonArchived = await request(app)
        .put(`/api/uptime/monitors/${monitorId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Updated' })
      expect(updateMonArchived.status).toBe(400)

      const delMonArchived = await request(app)
        .delete(`/api/uptime/monitors/${monitorId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(delMonArchived.status).toBe(400)

      // Permanent delete cascades
      const permDelRes = await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(permDelRes.status).toBe(204)

      expect(
        db.prepare('SELECT id FROM uptime_services WHERE project_id = ?').all(projectId),
      ).toHaveLength(0)
      expect(
        db.prepare('SELECT id FROM uptime_monitors WHERE project_id = ?').all(projectId),
      ).toHaveLength(0)
    })
  })
})
