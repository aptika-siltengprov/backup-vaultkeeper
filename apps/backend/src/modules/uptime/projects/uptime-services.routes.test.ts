import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Uptime Services API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-services-test-${Date.now()}@mail.local`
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
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM projects').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 for service endpoints when unauthenticated', async () => {
      expect((await request(app).post('/api/uptime/projects/1/services').send({})).status).toBe(401)
      expect((await request(app).get('/api/uptime/services/1')).status).toBe(401)
      expect((await request(app).put('/api/uptime/services/1').send({})).status).toBe(401)
      expect((await request(app).delete('/api/uptime/services/1')).status).toBe(401)
    })
  })

  describe('Service CRUD & Validations', () => {
    it('creates a service under a project via POST /api/uptime/projects/:projectId/services', async () => {
      const createProj = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'API Project', key: 'API' })

      const projectId = createProj.body.id

      const res = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Auth Gateway', description: 'Handles tokens' })

      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.project_id).toBe(projectId)
      expect(res.body.name).toBe('Auth Gateway')
      expect(res.body.description).toBe('Handles tokens')
      expect(res.body.health_state).toBe('UNKNOWN')
    })

    it('returns 404 when creating a service under non-existent project', async () => {
      const res = await request(app)
        .post('/api/uptime/projects/999999/services')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Orphan Service' })

      expect(res.status).toBe(404)
    })

    it('gets a single service by ID with GET /api/uptime/services/:serviceId', async () => {
      const createProj = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Inspect Project', key: 'INSP' })

      const projectId = createProj.body.id

      const createSvc = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Inspect Svc', description: 'Inspected' })

      const serviceId = createSvc.body.id

      const getRes = await request(app)
        .get(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(getRes.status).toBe(200)
      expect(getRes.body.id).toBe(serviceId)
      expect(getRes.body.project_id).toBe(projectId)
      expect(getRes.body.name).toBe('Inspect Svc')
      expect(getRes.body.description).toBe('Inspected')
      expect(getRes.body.health_state).toBe('UNKNOWN')
    })

    it('returns 404 when getting non-existent service', async () => {
      const res = await request(app)
        .get('/api/uptime/services/999999')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(res.status).toBe(404)
    })

    it('updates a service with PUT /api/uptime/services/:serviceId', async () => {
      const createProj = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'P1', key: 'P1' })

      const createSvc = await request(app)
        .post(`/api/uptime/projects/${createProj.body.id}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Original Svc' })

      const serviceId = createSvc.body.id

      const updateRes = await request(app)
        .put(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Updated Svc', description: 'Updated desc' })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body.name).toBe('Updated Svc')
      expect(updateRes.body.description).toBe('Updated desc')
    })

    it('deletes a service with DELETE /api/uptime/services/:serviceId', async () => {
      const createProj = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'P2', key: 'P2' })

      const createSvc = await request(app)
        .post(`/api/uptime/projects/${createProj.body.id}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Svc To Delete' })

      const serviceId = createSvc.body.id

      const delRes = await request(app)
        .delete(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(delRes.status).toBe(200)

      const svcRow = db.prepare('SELECT id FROM uptime_services WHERE id = ?').get(serviceId)
      expect(svcRow).toBeUndefined()
    })
  })
})
