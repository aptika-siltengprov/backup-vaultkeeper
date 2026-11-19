import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Uptime Monitors CRUD API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let testProjectId: number
  let testServiceId: number

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-mon-crud-test-${Date.now()}@mail.local`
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
      expect((await request(app).post('/api/uptime/monitors').send({})).status).toBe(401)
      expect((await request(app).get('/api/uptime/monitors/1')).status).toBe(401)
      expect((await request(app).put('/api/uptime/monitors/1').send({})).status).toBe(401)
      expect((await request(app).delete('/api/uptime/monitors/1')).status).toBe(401)
      expect((await request(app).post('/api/uptime/monitors/1/pause')).status).toBe(401)
      expect((await request(app).post('/api/uptime/monitors/1/resume')).status).toBe(401)
    })
  })

  describe('Monitor Creation & Type Validation', () => {
    it('creates an HTTP monitor with assertions, tags, and masks bearer secret', async () => {
      const res = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Main API Ping',
          type: 'http',
          target_url: 'https://api.example.com/health',
          http_method: 'GET',
          interval_seconds: 60,
          timeout_ms: 5000,
          auth_type: 'bearer',
          auth_config: { token: 'super-secret-token-123' },
          assertions: [
            { type: 'status_code', value: '200-299' },
            { type: 'keyword_present', value: 'OK' },
          ],
          tags: ['production', 'api'],
          environment: 'production',
        })

      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe('Main API Ping')
      expect(res.body.type).toBe('http')
      expect(res.body.state).toBe('UNKNOWN')
      expect(res.body.auth_type).toBe('bearer')
      expect(res.body.auth_config).toEqual({ token: '••••••••' })
      expect(res.body.assertions).toHaveLength(2)
      expect(res.body.tags).toEqual(['api', 'production'])
    })

    it('creates TCP, DNS, and SSL monitors with type-specific validation', async () => {
      const tcpRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Database TCP Ping',
          type: 'tcp',
          target_host: 'db.internal.net',
          target_port: 5432,
        })
      expect(tcpRes.status).toBe(201)
      expect(tcpRes.body.target_host).toBe('db.internal.net')
      expect(tcpRes.body.target_port).toBe(5432)

      const dnsRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'DNS Resolution Check',
          type: 'dns',
          target_host: 'example.com',
          dns_record_type: 'A',
          dns_expected_value: '93.184.216.34',
        })
      expect(dnsRes.status).toBe(201)
      expect(dnsRes.body.dns_record_type).toBe('A')

      const sslRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'SSL Expiry Check',
          type: 'ssl',
          target_host: 'example.com',
          ssl_warn_days: 21,
        })
      expect(sslRes.status).toBe(201)
      expect(sslRes.body.ssl_warn_days).toBe(21)
      expect(sslRes.body.target_port).toBe(443)
    })

    it('enforces validation: interval >= 30, invalid URLs, missing host/port', async () => {
      const intervalRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Too fast',
          type: 'http',
          target_url: 'https://example.com',
          interval_seconds: 10,
        })
      expect(intervalRes.status).toBe(400)

      const badUrlRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Bad URL',
          type: 'http',
          target_url: 'not-a-valid-url',
        })
      expect(badUrlRes.status).toBe(400)

      const noPortTcp = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'TCP no port',
          type: 'tcp',
          target_host: 'example.com',
        })
      expect(noPortTcp.status).toBe(400)
    })

    it('enforces type immutability on update (cannot change http to tcp)', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Immutable Type Mon',
          type: 'http',
          target_url: 'https://example.com',
        })

      const updateRes = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          type: 'tcp',
          target_host: 'example.com',
          target_port: 80,
        })
      expect(updateRes.status).toBe(400)
      expect(updateRes.body.message).toMatch(/type cannot be changed/i)
    })

    it('preserves secret when update sends masked placeholder or omits secret', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Basic Auth Mon',
          type: 'http',
          target_url: 'https://example.com/protected',
          auth_type: 'basic',
          auth_config: { username: 'admin', password: 'my-very-secret-password' },
        })
      expect(createRes.status).toBe(201)
      expect(createRes.body.auth_config).toEqual({ username: 'admin', password: '••••••••' })

      const updateRes1 = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Updated Name',
          auth_config: { username: 'admin-renamed', password: '••••••••' },
        })
      expect(updateRes1.status).toBe(200)
      expect(updateRes1.body.name).toBe('Updated Name')
      expect(updateRes1.body.auth_config).toEqual({
        username: 'admin-renamed',
        password: '••••••••',
      })

      const { decrypt } = await import('../../../utils/encryption.js')
      const { config } = await import('../../../config/index.js')
      const row = db
        .prepare('SELECT auth_config_encrypted FROM uptime_monitors WHERE id = ?')
        .get(createRes.body.id) as { auth_config_encrypted: string }
      const decrypted = JSON.parse(decrypt(row.auth_config_encrypted, config.betterAuthSecret))
      expect(decrypted.username).toBe('admin-renamed')
      expect(decrypted.password).toBe('my-very-secret-password')
    })

    it('rotates secret when new plaintext secret is provided in update', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Bearer Mon',
          type: 'http',
          target_url: 'https://test.com',
          auth_type: 'bearer',
          auth_config: { token: 'initial-token' },
        })
      expect(createRes.status).toBe(201)

      const updateRes = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          auth_config: { token: 'rotated-new-token' },
        })
      expect(updateRes.status).toBe(200)

      const { decrypt } = await import('../../../utils/encryption.js')
      const { config } = await import('../../../config/index.js')
      const row = db
        .prepare('SELECT auth_config_encrypted FROM uptime_monitors WHERE id = ?')
        .get(createRes.body.id) as { auth_config_encrypted: string }
      const decrypted = JSON.parse(decrypt(row.auth_config_encrypted, config.betterAuthSecret))
      expect(decrypted.token).toBe('rotated-new-token')
    })

    it('does not leak old plaintext credentials when changing auth_type on update', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Auth Switch Leak Test',
          type: 'http',
          target_url: 'https://test.com',
          auth_type: 'bearer',
          auth_config: { token: 'sensitive-bearer-secret' },
        })
      expect(createRes.status).toBe(201)

      const updateRes = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          auth_type: 'basic',
          auth_config: { username: 'admin', password: 'new-password' },
        })
      expect(updateRes.status).toBe(200)
      expect(updateRes.body.auth_type).toBe('basic')
      expect(updateRes.body.auth_config.password).toBe('••••••••')
      expect(updateRes.body.auth_config.token).toBeUndefined()
    })

    it('defaults target_port to 443 when omitted for ssl monitor', async () => {
      const res = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'SSL Default Port Check',
          type: 'ssl',
          target_host: 'example.com',
        })
      expect(res.status).toBe(201)
      expect(res.body.target_port).toBe(443)
    })

    it('supports and masks query parameter API keys in auth_config', async () => {
      const res = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Query API Key Mon',
          type: 'http',
          target_url: 'https://api.example.com',
          auth_type: 'api_key',
          auth_config: {
            query_param_name: 'key',
            query_param_value: 'super-secret-key-query',
          },
        })
      expect(res.status).toBe(201)
      expect(res.body.auth_config.query_param_name).toBe('key')
      expect(res.body.auth_config.query_param_value).toBe('••••••••')
    })

    it('rejects unrequested SOA DNS record type', async () => {
      const res = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'DNS SOA Check',
          type: 'dns',
          target_host: 'example.com',
          dns_record_type: 'SOA',
        })
      expect(res.status).toBe(400)
    })

    it('returns metrics and rollups for monitor', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Metrics Test Mon',
          type: 'http',
          target_url: 'https://test.com',
        })
      const monId = createRes.body.id

      const res = await request(app)
        .get(`/api/uptime/monitors/${monId}/metrics`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(res.status).toBe(200)
      expect(res.body.monitor_id).toBe(monId)
      expect(res.body.availability).toBeDefined()
      expect(res.body.latency).toBeDefined()
      expect(Array.isArray(res.body.raw_checks)).toBe(true)
      expect(Array.isArray(res.body.hourly_rollups)).toBe(true)

      const windowRes = await request(app)
        .get(`/api/uptime/monitors/${monId}/metrics?rawWindow=7d&hourlyWindow=90d`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(windowRes.status).toBe(200)
    })
  })
})
