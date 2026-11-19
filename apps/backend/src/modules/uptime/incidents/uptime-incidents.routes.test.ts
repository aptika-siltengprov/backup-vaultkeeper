import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Uptime Incidents API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let testProjectId: number
  let testServiceId: number
  let testMonitorId: number

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-inc-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Incident Tester',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM projects').run()

    const now = new Date().toISOString()
    const proj = db
      .prepare(
        'INSERT INTO projects (name, key, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get('Test Incident Proj', 'test-inc-proj', 'Desc', now, now) as { id: number }
    testProjectId = proj.id

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get(testProjectId, 'API Service', 'API Desc', now, now) as { id: number }
    testServiceId = svc.id

    const mon = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_url, created_at, updated_at
        ) VALUES (?, ?, ?, 'http', 'UP', 1, 'https://api.example.com', ?, ?) RETURNING id`,
      )
      .get(testProjectId, testServiceId, 'API Mon', now, now) as { id: number }
    testMonitorId = mon.id
  })

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/uptime/incidents')
    expect(res.status).toBe(401)
  })

  it('creates a manual incident with 201', async () => {
    const res = await request(app)
      .post('/api/uptime/incidents')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        monitorId: testMonitorId,
        title: 'Manual Outage',
        severity: 'down',
        message: 'Network cable cut',
      })

    expect(res.status).toBe(201)
    expect(res.body.id).toBeDefined()
    expect(res.body.title).toBe('Manual Outage')
    expect(res.body.status).toBe('open')
    expect(res.body.events).toHaveLength(1)
    expect(res.body.events[0].event_type).toBe('opened')
    expect(res.body.events[0].message).toBe('Network cable cut')
  })

  it('lists and filters incidents', async () => {
    const createRes = await request(app)
      .post('/api/uptime/incidents')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        monitorId: testMonitorId,
        title: 'Incident to List',
        severity: 'degraded',
      })
    const incId = createRes.body.id

    const listRes = await request(app)
      .get('/api/uptime/incidents')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .query({ status: 'open', monitorId: testMonitorId, projectId: testProjectId })

    expect(listRes.status).toBe(200)
    expect(Array.isArray(listRes.body)).toBe(true)
    expect(listRes.body).toHaveLength(1)
    expect(listRes.body[0].id).toBe(incId)
  })

  it('fetches an incident by id with full timeline', async () => {
    const createRes = await request(app)
      .post('/api/uptime/incidents')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        monitorId: testMonitorId,
        title: 'Timeline Test',
      })
    const incId = createRes.body.id

    const getRes = await request(app)
      .get(`/api/uptime/incidents/${incId}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(getRes.status).toBe(200)
    expect(getRes.body.id).toBe(incId)
    expect(getRes.body.events).toHaveLength(1)
  })

  it('appends a note to incident timeline', async () => {
    const createRes = await request(app)
      .post('/api/uptime/incidents')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        monitorId: testMonitorId,
        title: 'Note Test',
      })
    const incId = createRes.body.id

    const noteRes = await request(app)
      .post(`/api/uptime/incidents/${incId}/notes`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ message: 'Investigating database logs' })

    expect(noteRes.status).toBe(201)
    expect(noteRes.body.event_type).toBe('note')
    expect(noteRes.body.message).toBe('Investigating database logs')
  })

  it('resolves an incident', async () => {
    const createRes = await request(app)
      .post('/api/uptime/incidents')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        monitorId: testMonitorId,
        title: 'Resolve Test',
      })
    const incId = createRes.body.id

    const resolveRes = await request(app)
      .post(`/api/uptime/incidents/${incId}/resolve`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ message: 'Issue resolved by database reboot' })

    expect(resolveRes.status).toBe(200)
    expect(resolveRes.body.status).toBe('resolved')
    expect(resolveRes.body.resolved_at).not.toBeNull()
  })

  it('validates status query filter and rejects invalid status with 400', async () => {
    const res = await request(app)
      .get('/api/uptime/incidents?status=invalid_status')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(res.status).toBe(400)
  })

  it('filters incidents by valid status open or resolved', async () => {
    await request(app)
      .post('/api/uptime/incidents')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        monitorId: testMonitorId,
        title: 'Open Incident',
      })

    const openRes = await request(app)
      .get('/api/uptime/incidents?status=open')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(openRes.status).toBe(200)
    expect(openRes.body).toHaveLength(1)
    expect(openRes.body[0].title).toBe('Open Incident')

    const resolvedRes = await request(app)
      .get('/api/uptime/incidents?status=resolved')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(resolvedRes.status).toBe(200)
    expect(resolvedRes.body).toHaveLength(0)
  })
})
