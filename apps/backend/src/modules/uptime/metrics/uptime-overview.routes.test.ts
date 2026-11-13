import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Uptime Overview API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-overview-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../../services/auth-service.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Overview Tester',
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
    db.prepare('DELETE FROM uptime_system_heartbeats').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()
  })

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/uptime/overview')
    expect(res.status).toBe(401)
  })

  it('returns overview payload with fleet counts, projects, and self monitoring', async () => {
    const res = await request(app).get('/api/uptime/overview').set('Cookie', sessionCookie)

    expect(res.status).toBe(200)
    expect(res.body.fleet_counts).toBeDefined()
    expect(res.body.fleet_counts.total).toBe(0)
    expect(Array.isArray(res.body.project_summaries)).toBe(true)
    expect(Array.isArray(res.body.active_incidents)).toBe(true)
    expect(Array.isArray(res.body.recent_recoveries)).toBe(true)
    expect(Array.isArray(res.body.ssl_warnings)).toBe(true)
    expect(Array.isArray(res.body.response_time_trends)).toBe(true)
    expect(res.body.self_monitoring).toBeDefined()
    expect(res.body.self_monitoring.scheduler).toBeDefined()
    expect(res.body.self_monitoring.worker).toBeDefined()
  })
})
