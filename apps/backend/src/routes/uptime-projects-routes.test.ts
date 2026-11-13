import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import type { ProjectRecord } from '../types/uptime-schemas.js'

describe('Uptime Projects & Services API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-test-${Date.now()}@mail.local`
    const { createUser } = await import('../services/auth-service.js')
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
    // Clear uptime tables in reverse FK order
    db.prepare('DELETE FROM uptime_check_queue').run()
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_monitor_tags').run()
    db.prepare('DELETE FROM uptime_tags').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 for all endpoints when unauthenticated', async () => {
      expect((await request(app).get('/api/uptime/projects')).status).toBe(401)
      expect((await request(app).post('/api/uptime/projects').send({})).status).toBe(401)
      expect((await request(app).get('/api/uptime/projects/1')).status).toBe(401)
      expect((await request(app).put('/api/uptime/projects/1').send({})).status).toBe(401)
      expect((await request(app).delete('/api/uptime/projects/1')).status).toBe(401)
      expect((await request(app).post('/api/uptime/projects/1/services').send({})).status).toBe(401)
      expect((await request(app).put('/api/uptime/services/1').send({})).status).toBe(401)
      expect((await request(app).delete('/api/uptime/services/1')).status).toBe(401)
    })
  })

  describe('Project CRUD & Validations', () => {
    it('creates a project with valid payload and returns 201', async () => {
      const res = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({
          name: 'Core Platform',
          slug: 'core-platform',
          description: 'Main production platform',
        })

      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe('Core Platform')
      expect(res.body.slug).toBe('core-platform')
      expect(res.body.description).toBe('Main production platform')
      expect(res.body.health_state).toBe('UNKNOWN') // default when no critical monitors exist
    })

    it('rejects invalid project payload with 400', async () => {
      const res = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({
          name: '',
          slug: 'Invalid Slug!',
        })

      expect(res.status).toBe(400)
      expect(res.body.status).toBe('error')
    })

    it('rejects duplicate project slug with 400', async () => {
      await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Project 1', slug: 'my-project' })

      const dupRes = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Project 2', slug: 'my-project' })

      expect(dupRes.status).toBe(400)
      expect(dupRes.body.message).toMatch(/slug already exists/i)
    })

    it('lists all projects with GET /api/uptime/projects including services_count and monitors_count', async () => {
      const p1 = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Project A', slug: 'project-a' })
      await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Project B', slug: 'project-b' })

      await request(app)
        .post(`/api/uptime/projects/${p1.body.id}/services`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Service A1' })

      const res = await request(app).get('/api/uptime/projects').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      const projects = res.body as ProjectRecord[]
      expect(projects.length).toBe(2)
      const projA = projects.find((p) => p.slug === 'project-a')
      const projB = projects.find((p) => p.slug === 'project-b')
      expect(projA?.services_count).toBe(1)
      expect(projA?.monitors_count).toBe(0)
      expect(projB?.services_count).toBe(0)
      expect(projB?.monitors_count).toBe(0)
    })

    it('fetches a project by ID with nested services and 404 for missing', async () => {
      const createRes = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Project Detail', slug: 'project-detail' })

      const projectId = createRes.body.id

      const getRes = await request(app)
        .get(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)

      expect(getRes.status).toBe(200)
      expect(getRes.body.id).toBe(projectId)
      expect(Array.isArray(getRes.body.services)).toBe(true)

      const notFound = await request(app)
        .get('/api/uptime/projects/999999')
        .set('Cookie', sessionCookie)
      expect(notFound.status).toBe(404)
    })

    it('updates a project with PUT /api/uptime/projects/:projectId', async () => {
      const createRes = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Original Name', slug: 'orig-slug' })

      const projectId = createRes.body.id

      const updateRes = await request(app)
        .put(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Updated Name', slug: 'updated-slug', description: 'New desc' })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body.name).toBe('Updated Name')
      expect(updateRes.body.slug).toBe('updated-slug')
      expect(updateRes.body.description).toBe('New desc')
    })

    it('deletes a project and cascades cleanup of child records', async () => {
      const createProj = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'To Delete', slug: 'to-delete' })

      const projectId = createProj.body.id

      // Create a service under it
      const createSvc = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Child Service' })
      const serviceId = createSvc.body.id

      const delRes = await request(app)
        .delete(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)

      expect(delRes.status).toBe(200)

      // Verify project gone
      const getProj = await request(app)
        .get(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      expect(getProj.status).toBe(404)

      // Verify service cascade deleted in DB
      const svcRow = db.prepare('SELECT id FROM uptime_services WHERE id = ?').get(serviceId)
      expect(svcRow).toBeUndefined()
    })
  })

  describe('Service CRUD & Validations', () => {
    it('creates a service under a project via POST /api/uptime/projects/:projectId/services', async () => {
      const createProj = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'API Project', slug: 'api-proj' })

      const projectId = createProj.body.id

      const res = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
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
        .send({ name: 'Orphan Service' })

      expect(res.status).toBe(404)
    })

    it('gets a single service by ID with GET /api/uptime/services/:serviceId', async () => {
      const createProj = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Inspect Project', slug: 'inspect-project' })

      const projectId = createProj.body.id

      const createSvc = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Inspect Svc', description: 'Inspected' })

      const serviceId = createSvc.body.id

      const getRes = await request(app)
        .get(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)

      expect(getRes.status).toBe(200)
      expect(getRes.body.id).toBe(serviceId)
      expect(getRes.body.project_id).toBe(projectId)
      expect(getRes.body.name).toBe('Inspect Svc')
      expect(getRes.body.description).toBe('Inspected')
      expect(getRes.body.health_state).toBe('UNKNOWN')
    })

    it('returns 404 when getting non-existent service', async () => {
      const res = await request(app).get('/api/uptime/services/999999').set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('updates a service with PUT /api/uptime/services/:serviceId', async () => {
      const createProj = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'P1', slug: 'p1' })

      const createSvc = await request(app)
        .post(`/api/uptime/projects/${createProj.body.id}/services`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Original Svc' })

      const serviceId = createSvc.body.id

      const updateRes = await request(app)
        .put(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Updated Svc', description: 'Updated desc' })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body.name).toBe('Updated Svc')
      expect(updateRes.body.description).toBe('Updated desc')
    })

    it('deletes a service with DELETE /api/uptime/services/:serviceId', async () => {
      const createProj = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'P2', slug: 'p2' })

      const createSvc = await request(app)
        .post(`/api/uptime/projects/${createProj.body.id}/services`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Svc To Delete' })

      const serviceId = createSvc.body.id

      const delRes = await request(app)
        .delete(`/api/uptime/services/${serviceId}`)
        .set('Cookie', sessionCookie)

      expect(delRes.status).toBe(200)

      const svcRow = db.prepare('SELECT id FROM uptime_services WHERE id = ?').get(serviceId)
      expect(svcRow).toBeUndefined()
    })
  })

  describe('Aggregate Health State Rollup Computation', () => {
    it('computes health state strictly from critical monitors using DOWN > UNKNOWN > DEGRADED > UP precedence', async () => {
      const createProj = await request(app)
        .post('/api/uptime/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Rollup Project', slug: 'rollup-project' })
      const projectId = createProj.body.id

      const createSvc1 = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Service 1' })
      const service1Id = createSvc1.body.id

      const createSvc2 = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Service 2' })
      const service2Id = createSvc2.body.id

      const now = new Date().toISOString()

      // Helper to insert a monitor directly into DB
      const insertMonitor = (serviceId: number, state: string, critical: number) => {
        db.prepare(
          `
          INSERT INTO uptime_monitors (
            project_id, service_id, name, type, state, critical, created_at, updated_at
          ) VALUES (?, ?, ?, 'http', ?, ?, ?, ?)
        `,
        ).run(projectId, serviceId, `Monitor ${state} crit=${critical}`, state, critical, now, now)
      }

      // Case 1: Service 1 has UP critical, Service 2 has DEGRADED critical
      // Service 1: UP, Service 2: DEGRADED, Project: DEGRADED
      insertMonitor(service1Id, 'UP', 1)
      insertMonitor(service2Id, 'DEGRADED', 1)

      let projRes = await request(app)
        .get(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      let projectBody = projRes.body as ProjectRecord
      expect(projectBody.health_state).toBe('DEGRADED')
      const svc1 = projectBody.services?.find((s) => s.id === service1Id)
      const svc2 = projectBody.services?.find((s) => s.id === service2Id)
      expect(svc1?.health_state).toBe('UP')
      expect(svc2?.health_state).toBe('DEGRADED')

      // Case 2: Add UNKNOWN critical to Service 1
      // UNKNOWN beats DEGRADED and UP: Service 1: UNKNOWN, Project: UNKNOWN
      insertMonitor(service1Id, 'UNKNOWN', 1)
      projRes = await request(app)
        .get(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      projectBody = projRes.body as ProjectRecord
      expect(projectBody.health_state).toBe('UNKNOWN')

      // Case 3: Add DOWN critical to Service 2
      // DOWN beats everything: Service 2: DOWN, Project: DOWN
      insertMonitor(service2Id, 'DOWN', 1)
      projRes = await request(app)
        .get(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      projectBody = projRes.body as ProjectRecord
      expect(projectBody.health_state).toBe('DOWN')

      // Case 4: Non-critical monitor with DOWN does NOT affect health state
      // Clean table and insert non-critical DOWN + critical UP
      db.prepare('DELETE FROM uptime_monitors').run()
      insertMonitor(service1Id, 'DOWN', 0) // non-critical DOWN!
      insertMonitor(service1Id, 'UP', 1) // critical UP

      projRes = await request(app)
        .get(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      projectBody = projRes.body as ProjectRecord
      const s1 = projectBody.services?.find((s) => s.id === service1Id)
      expect(s1?.health_state).toBe('UP')
      expect(projectBody.health_state).toBe('UP')

      // Case 5: PAUSED critical monitor is ignored
      db.prepare('DELETE FROM uptime_monitors').run()
      insertMonitor(service1Id, 'PAUSED', 1)
      insertMonitor(service1Id, 'UP', 1)
      projRes = await request(app)
        .get(`/api/uptime/projects/${projectId}`)
        .set('Cookie', sessionCookie)
      projectBody = projRes.body as ProjectRecord
      expect(projectBody.health_state).toBe('UP')
    })
  })
})
