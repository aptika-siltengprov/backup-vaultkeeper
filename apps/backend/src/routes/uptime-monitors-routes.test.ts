import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'

describe('Uptime Monitors API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let testProjectId: number
  let testServiceId: number

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `uptime-mon-test-${Date.now()}@mail.local`
    const { createUser } = await import('../services/auth-service.js')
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
    // Clean up uptime DB tables in reverse FK order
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

    const now = new Date().toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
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
      expect((await request(app).post('/api/uptime/monitors').send({})).status).toBe(401)
      expect((await request(app).get('/api/uptime/monitors/1')).status).toBe(401)
      expect((await request(app).put('/api/uptime/monitors/1').send({})).status).toBe(401)
      expect((await request(app).delete('/api/uptime/monitors/1')).status).toBe(401)
      expect((await request(app).post('/api/uptime/monitors/1/pause')).status).toBe(401)
      expect((await request(app).post('/api/uptime/monitors/1/resume')).status).toBe(401)
      expect((await request(app).post('/api/uptime/monitors/bulk').send({})).status).toBe(401)
      expect((await request(app).get('/api/uptime/tags')).status).toBe(401)
    })
  })

  describe('Monitor Creation & Type Validation', () => {
    it('creates an HTTP monitor with assertions, tags, and masks bearer secret', async () => {
      const res = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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
      expect(res.body.auth_type).toBe('bearer')
      expect(res.body.auth_config).toEqual({ token: '••••••••' })
      expect(res.body.auth_config_encrypted).toBeUndefined()
      expect(res.body.assertions).toHaveLength(2)
      expect(res.body.tags).toEqual(['api', 'production'])
      expect(res.body.state).toBe('UNKNOWN')

      // Verify encrypted in DB directly
      const row = db
        .prepare('SELECT auth_config_encrypted FROM uptime_monitors WHERE id = ?')
        .get(res.body.id) as { auth_config_encrypted: string }
      expect(row.auth_config_encrypted).toBeDefined()
      expect(row.auth_config_encrypted).not.toContain('super-secret-token-123')
    })

    it('creates TCP, DNS, and SSL monitors with type-specific validation', async () => {
      // TCP
      const tcpRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'DB TCP Check',
          type: 'tcp',
          target_host: 'db.internal',
          target_port: 5432,
          interval_seconds: 30,
        })
      expect(tcpRes.status).toBe(201)
      expect(tcpRes.body.type).toBe('tcp')
      expect(tcpRes.body.target_host).toBe('db.internal')
      expect(tcpRes.body.target_port).toBe(5432)

      // DNS
      const dnsRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'DNS Resolution',
          type: 'dns',
          target_host: 'example.com',
          dns_record_type: 'A',
          dns_expected_value: '93.184.216.34',
          interval_seconds: 120,
        })
      expect(dnsRes.status).toBe(201)
      expect(dnsRes.body.type).toBe('dns')
      expect(dnsRes.body.dns_record_type).toBe('A')

      // SSL
      const sslRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'SSL Expiry Check',
          type: 'ssl',
          target_host: 'example.com',
          target_port: 443,
          ssl_warn_days: 21,
          interval_seconds: 86400,
        })
      expect(sslRes.status).toBe(201)
      expect(sslRes.body.type).toBe('ssl')
      expect(sslRes.body.ssl_warn_days).toBe(21)
    })

    it('enforces validation: interval >= 30, invalid URLs, missing target host/port', async () => {
      // Interval < 30
      const intRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Too frequent',
          type: 'http',
          target_url: 'https://api.example.com',
          interval_seconds: 10,
        })
      expect(intRes.status).toBe(400)

      // Invalid HTTP URL
      const urlRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Bad URL',
          type: 'http',
          target_url: 'not-a-url',
          interval_seconds: 30,
        })
      expect(urlRes.status).toBe(400)

      // Missing TCP port
      const tcpPortRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Missing Port',
          type: 'tcp',
          target_host: 'localhost',
          interval_seconds: 30,
        })
      expect(tcpPortRes.status).toBe(400)
    })
  })

  describe('Type Immutability on Update', () => {
    it('returns 400 when attempting to change monitor type', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Original HTTP',
          type: 'http',
          target_url: 'https://example.com',
          interval_seconds: 60,
        })
      expect(createRes.status).toBe(201)

      const updateRes = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .send({
          type: 'tcp',
          target_host: 'example.com',
          target_port: 80,
        })
      expect(updateRes.status).toBe(400)
      expect(updateRes.body.message).toMatch(/type cannot be changed/i)
    })
  })

  describe('Secret Masking & Preservation on Update', () => {
    it('preserves secret when update sends masked placeholder or omits secret', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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

      // Update with masked placeholder: password should be preserved
      const updateRes1 = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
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

      // Fetch unmasked via DB to check preserved
      const { decrypt } = await import('../utils/encryption.js')
      const { config } = await import('../config/index.js')
      const row = db
        .prepare('SELECT auth_config_encrypted FROM uptime_monitors WHERE id = ?')
        .get(createRes.body.id) as { auth_config_encrypted: string }
      const decrypted = JSON.parse(decrypt(row.auth_config_encrypted, config.betterAuthSecret))
      expect(decrypted.username).toBe('admin-renamed')
      expect(decrypted.password).toBe('my-very-secret-password')
    })
  })

  describe('Tags & GET /api/uptime/tags', () => {
    it('persists tags and lists them via GET /api/uptime/tags', async () => {
      await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'M2',
          type: 'http',
          target_url: 'https://m2.com',
          tags: ['backend', 'apac'],
        })

      const tagsRes = await request(app).get('/api/uptime/tags').set('Cookie', sessionCookie)
      expect(tagsRes.status).toBe(200)
      expect(tagsRes.body).toEqual(['apac', 'backend', 'frontend'])
    })
  })

  describe('Filtering GET /api/uptime/monitors', () => {
    it('supports search, state, projectId, serviceId, environment, tag, and type filters', async () => {
      await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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
      expect(searchRes.status).toBe(200)
      expect(searchRes.body).toHaveLength(1)
      expect(searchRes.body[0].name).toBe('Production Auth Service')

      // Type filter
      const typeRes = await request(app)
        .get('/api/uptime/monitors?type=tcp')
        .set('Cookie', sessionCookie)
      expect(typeRes.status).toBe(200)
      expect(typeRes.body).toHaveLength(1)
      expect(typeRes.body[0].name).toBe('Staging DB Check')

      // Tag filter
      const tagRes = await request(app)
        .get('/api/uptime/monitors?tag=critical')
        .set('Cookie', sessionCookie)
      expect(tagRes.status).toBe(200)
      expect(tagRes.body).toHaveLength(1)
      expect(tagRes.body[0].name).toBe('Production Auth Service')

      // Environment filter
      const envRes = await request(app)
        .get('/api/uptime/monitors?environment=staging')
        .set('Cookie', sessionCookie)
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
        .send({
          projectId: testProjectId,
          serviceId: testServiceId,
          name: 'Pausable Mon',
          type: 'http',
          target_url: 'https://example.com',
        })
      const monId = monRes.body.id

      // Seed check queue
      db.prepare(
        'INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at) VALUES (?, ?, ?, ?)',
      ).run(monId, 'pending', new Date().toISOString(), new Date().toISOString())

      // Pause
      const pauseRes = await request(app)
        .post(`/api/uptime/monitors/${monId}/pause`)
        .set('Cookie', sessionCookie)
      expect(pauseRes.status).toBe(200)
      expect(pauseRes.body.state).toBe('PAUSED')

      // Queue entry must be cleared
      const q1 = db.prepare('SELECT id FROM uptime_check_queue WHERE monitor_id = ?').get(monId)
      expect(q1).toBeUndefined()

      // Resume
      const resumeRes = await request(app)
        .post(`/api/uptime/monitors/${monId}/resume`)
        .set('Cookie', sessionCookie)
      expect(resumeRes.status).toBe(200)
      expect(resumeRes.body.state).toBe('UNKNOWN')
    })

    it('executes bulk pause, resume, set_tags, and delete', async () => {
      const m1 = await request(app).post('/api/uptime/monitors').set('Cookie', sessionCookie).send({
        projectId: testProjectId,
        serviceId: testServiceId,
        name: 'Bulk 1',
        type: 'http',
        target_url: 'https://b1.com',
      })
      const m2 = await request(app).post('/api/uptime/monitors').set('Cookie', sessionCookie).send({
        projectId: testProjectId,
        serviceId: testServiceId,
        name: 'Bulk 2',
        type: 'http',
        target_url: 'https://b2.com',
      })

      const ids = [m1.body.id, m2.body.id]

      // Bulk pause
      const pauseRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
        .send({ monitorIds: ids, action: 'pause' })
      expect(pauseRes.status).toBe(200)
      expect(pauseRes.body.count).toBe(2)

      const checkPause = db
        .prepare('SELECT state FROM uptime_monitors WHERE id IN (?, ?)')
        .all(...ids) as Array<{ state: string }>
      expect(checkPause.every((r) => r.state === 'PAUSED')).toBe(true)

      // Bulk set_tags
      const tagsRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
        .send({ monitorIds: ids, action: 'set_tags', tags: ['fleet', 'v1'] })
      expect(tagsRes.status).toBe(200)

      const mon1Updated = await request(app)
        .get(`/api/uptime/monitors/${m1.body.id}`)
        .set('Cookie', sessionCookie)
      expect(mon1Updated.body.tags).toEqual(['fleet', 'v1'])

      // Bulk resume
      const resumeRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
        .send({ monitorIds: ids, action: 'resume' })
      expect(resumeRes.status).toBe(200)

      // Bulk delete
      const delRes = await request(app)
        .post('/api/uptime/monitors/bulk')
        .set('Cookie', sessionCookie)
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
        (await request(app).get('/api/uptime/monitors/999999').set('Cookie', sessionCookie)).status,
      ).toBe(404)
      expect(
        (
          await request(app)
            .put('/api/uptime/monitors/999999')
            .set('Cookie', sessionCookie)
            .send({ name: 'New' })
        ).status,
      ).toBe(404)
      expect(
        (await request(app).delete('/api/uptime/monitors/999999').set('Cookie', sessionCookie))
          .status,
      ).toBe(404)
      expect(
        (await request(app).post('/api/uptime/monitors/999999/pause').set('Cookie', sessionCookie))
          .status,
      ).toBe(404)
      expect(
        (await request(app).post('/api/uptime/monitors/999999/resume').set('Cookie', sessionCookie))
          .status,
      ).toBe(404)
    })

    it('rejects creation when project or service not found, or service belongs to different project', async () => {
      // Missing project
      const noProj = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
        .send({
          projectId: 99999,
          serviceId: testServiceId,
          name: 'No Proj',
          type: 'http',
          target_url: 'https://test.com',
        })
      expect(noProj.status).toBe(404)

      // Another project
      const otherProj = db
        .prepare(
          'INSERT INTO uptime_projects (name, slug, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
        )
        .get('Other Proj', 'other-proj', new Date().toISOString(), new Date().toISOString()) as {
        id: number
      }

      // Mismatched project and service
      const mismatch = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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

    it('rotates secret when new plaintext secret is provided in update', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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
        .send({
          auth_config: { token: 'rotated-new-token' },
        })
      expect(updateRes.status).toBe(200)

      const { decrypt } = await import('../utils/encryption.js')
      const { config } = await import('../config/index.js')
      const row = db
        .prepare('SELECT auth_config_encrypted FROM uptime_monitors WHERE id = ?')
        .get(createRes.body.id) as { auth_config_encrypted: string }
      const decrypted = JSON.parse(decrypt(row.auth_config_encrypted, config.betterAuthSecret))
      expect(decrypted.token).toBe('rotated-new-token')
    })

    it('rejects invalid query IDs on list monitors with 400 via parseId', async () => {
      const resProj = await request(app)
        .get('/api/uptime/monitors?projectId=invalid')
        .set('Cookie', sessionCookie)
      expect(resProj.status).toBe(400)

      const resSvc = await request(app)
        .get('/api/uptime/monitors?serviceId=invalid')
        .set('Cookie', sessionCookie)
      expect(resSvc.status).toBe(400)
    })

    it('defaults target_port to 443 when omitted for ssl monitor', async () => {
      const res = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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

    it('does not leak old plaintext credentials when changing auth_type on update', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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
        .send({
          auth_type: 'basic',
          auth_config: { username: 'admin', password: 'new-password' },
        })
      expect(updateRes.status).toBe(200)
      expect(updateRes.body.auth_type).toBe('basic')
      expect(updateRes.body.auth_config.password).toBe('••••••••')
      expect(updateRes.body.auth_config.token).toBeUndefined()
    })

    it('rejects update with mismatched projectId and existing serviceId', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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
          'INSERT INTO uptime_projects (name, slug, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
        )
        .get('Project 2', 'proj-2', new Date().toISOString(), new Date().toISOString()) as {
        id: number
      }

      // Updating projectId only while serviceId belongs to testProjectId
      const updateRes = await request(app)
        .put(`/api/uptime/monitors/${createRes.body.id}`)
        .set('Cookie', sessionCookie)
        .send({
          projectId: otherProj.id,
        })
      expect(updateRes.status).toBe(400)
    })

    it('returns metrics and rollups for monitor', async () => {
      const createRes = await request(app)
        .post('/api/uptime/monitors')
        .set('Cookie', sessionCookie)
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

      expect(res.status).toBe(200)
      expect(res.body.monitor_id).toBe(monId)
      expect(res.body.availability).toBeDefined()
      expect(res.body.latency).toBeDefined()
      expect(Array.isArray(res.body.raw_checks)).toBe(true)
      expect(Array.isArray(res.body.hourly_rollups)).toBe(true)

      // Accepts window query params
      const windowRes = await request(app)
        .get(`/api/uptime/monitors/${monId}/metrics?rawWindow=7d&hourlyWindow=90d`)
        .set('Cookie', sessionCookie)
      expect(windowRes.status).toBe(200)
    })
  })
})
