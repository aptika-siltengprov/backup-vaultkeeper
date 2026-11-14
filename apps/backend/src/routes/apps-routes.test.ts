import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import path from 'node:path'
import fs from 'node:fs'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'

describe('Apps API Endpoints', () => {
  let app: any
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-api-${Date.now()}@mail.local`
    const { createUser } = await import('../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'API User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    db.prepare('DELETE FROM app_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM apps').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 for all endpoints when unauthenticated', async () => {
      const getRes = await request(app).get('/api/apps')
      expect(getRes.status).toBe(401)

      const postRes = await request(app).post('/api/apps').send({})
      expect(postRes.status).toBe(401)

      const getSingleRes = await request(app).get('/api/apps/1')
      expect(getSingleRes.status).toBe(401)

      const putRes = await request(app).put('/api/apps/1').send({})
      expect(putRes.status).toBe(401)

      const delRes = await request(app).delete('/api/apps/1')
      expect(delRes.status).toBe(401)

      const tagsRes = await request(app).get('/api/apps/tags')
      expect(tagsRes.status).toBe(401)
    })
  })

  describe('POST /api/apps', () => {
    it('creates an app with valid payload', async () => {
      const res = await request(app)
        .post('/api/apps')
        .set('Cookie', sessionCookie)
        .send({
          name: 'My App',
          url: 'http://localhost:8080',
          description: 'Custom description',
          status: 'active',
          tags: ['first', 'second'],
        })

      expect(res.status).toBe(201)
      expect(res.body.name).toBe('My App')
      expect(res.body.tags).toEqual(expect.arrayContaining(['first', 'second']))
      expect(res.body.id).toBeDefined()
      expect(res.body.trigger_token).toMatch(/^tr_[0-9a-f]{32}$/)
    })

    it('rejects invalid fields with 400', async () => {
      const res = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: '', // Empty name
        url: 'not-a-url',
        status: 'invalid-status',
      })

      expect(res.status).toBe(400)
      expect(res.body.status).toBe('error')
    })

    it('creates app with file upload logo', async () => {
      const logoBuffer = Buffer.from('fake-logo-binary-data')
      const res = await request(app)
        .post('/api/apps')
        .set('Cookie', sessionCookie)
        .field('name', 'App With Logo')
        .field('url', 'https://127.0.0.1:443')
        .field('status', 'active')
        .attach('logo', logoBuffer, { filename: 'my-logo.png', contentType: 'image/png' })

      expect(res.status).toBe(201)
      expect(res.body.logo_path).toBeDefined()
      expect(res.body.logo_path).toContain('uploads/logos/my-logo')

      // Clean up uploaded logo file
      const fullPath = path.resolve(process.cwd(), res.body.logo_path)
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath)
      }
    })

    it('rejects oversized file uploads with 400', async () => {
      // 600 KB file (limit is 500 KB)
      const oversizedBuffer = Buffer.alloc(600 * 1024)
      const res = await request(app)
        .post('/api/apps')
        .set('Cookie', sessionCookie)
        .field('name', 'Too Big Logo App')
        .field('url', 'http://localhost:3000')
        .field('status', 'active')
        .attach('logo', oversizedBuffer, { filename: 'huge.png', contentType: 'image/png' })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('limit')
    })
  })

  describe('GET /api/apps', () => {
    it('returns all apps with tags', async () => {
      // Create test apps directly in DB
      db.prepare(
        `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App X', 'http://x.com', 'active', '2026-06-16T12:00:00.000Z', '2026-06-16T12:00:00.000Z')
      `,
      ).run()

      const res = await request(app).get('/api/apps').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(Array.isArray(res.body)).toBe(true)
      expect(res.body).toHaveLength(1)
      expect(res.body[0].name).toBe('App X')
    })
  })

  describe('GET /api/apps/:id', () => {
    it('returns single app by ID', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App Single', 'http://single.com', 'active', '2026-06-16T12:00:00.000Z', '2026-06-16T12:00:00.000Z')
      `,
        )
        .run()
      const id = insertRes.lastInsertRowid

      const res = await request(app).get(`/api/apps/${id}`).set('Cookie', sessionCookie)
      expect(res.status).toBe(200)
      expect(res.body.name).toBe('App Single')
    })

    it('returns 404 if app not found', async () => {
      const res = await request(app).get('/api/apps/999999').set('Cookie', sessionCookie)
      expect(res.status).toBe(404)
    })
  })

  describe('PUT /api/apps/:id', () => {
    it('updates existing app fields', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('Old App', 'http://old.com', 'active', '2026-06-16T12:00:00.000Z', '2026-06-16T12:00:00.000Z')
      `,
        )
        .run()
      const id = insertRes.lastInsertRowid

      const res = await request(app).put(`/api/apps/${id}`).set('Cookie', sessionCookie).send({
        name: 'New App Name',
        url: 'http://new-url.com',
        status: 'inactive',
      })

      expect(res.status).toBe(200)
      expect(res.body.name).toBe('New App Name')
      expect(res.body.status).toBe('inactive')
    })

    it('clears logo when clearLogo=true is sent via multipart', async () => {
      // Create an app with a logo file
      const logoBuffer = Buffer.from('fake-logo-data')
      const createRes = await request(app)
        .post('/api/apps')
        .set('Cookie', sessionCookie)
        .field('name', 'App With Logo')
        .field('url', 'https://localhost:3000')
        .field('status', 'active')
        .attach('logo', logoBuffer, { filename: 'logo.png', contentType: 'image/png' })

      expect(createRes.status).toBe(201)
      expect(createRes.body.logo_path).toBeDefined()
      const logoPath = path.resolve(process.cwd(), createRes.body.logo_path)
      expect(fs.existsSync(logoPath)).toBe(true)

      const id = createRes.body.id

      // Now update with clearLogo=true to remove the logo
      const updateRes = await request(app)
        .put(`/api/apps/${id}`)
        .set('Cookie', sessionCookie)
        .field('name', 'App With Logo')
        .field('url', 'https://localhost:3000')
        .field('status', 'active')
        .field('clearLogo', 'true')

      expect(updateRes.status).toBe(200)
      expect(updateRes.body.logo_path).toBeNull()
      // Logo file should be removed from disk
      expect(fs.existsSync(logoPath)).toBe(false)
    })
  })

  describe('DELETE /api/apps/:id', () => {
    it('deletes app and cleans up associations', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('Del Me', 'http://del.com', 'active', '2026-06-16T12:00:00.000Z', '2026-06-16T12:00:00.000Z')
      `,
        )
        .run()
      const id = insertRes.lastInsertRowid

      const res = await request(app).delete(`/api/apps/${id}`).set('Cookie', sessionCookie)
      expect(res.status).toBe(204)

      const getRes = await request(app).get(`/api/apps/${id}`).set('Cookie', sessionCookie)
      expect(getRes.status).toBe(404)
    })
  })

  describe('GET /api/apps/tags', () => {
    it('returns distinct tag names', async () => {
      // Setup direct database tag mappings
      db.prepare(
        `INSERT INTO apps (id, name, url, status, created_at, updated_at) VALUES (10, 'App T1', 'http://t1.com', 'active', 'now', 'now')`,
      ).run()
      db.prepare(`INSERT INTO tags (id, name) VALUES (20, 'cool-tag')`).run()
      db.prepare(`INSERT INTO app_tags (app_id, tag_id) VALUES (10, 20)`).run()

      const res = await request(app).get('/api/apps/tags').set('Cookie', sessionCookie)
      expect(res.status).toBe(200)
      expect(res.body).toEqual(['cool-tag'])
    })
  })

  describe('POST /api/apps/:id/trigger-token/regenerate', () => {
    it('requires authentication', async () => {
      const res = await request(app).post('/api/apps/1/trigger-token/regenerate').send({})
      expect(res.status).toBe(401)
    })

    it('regenerates trigger token successfully for an existing app', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App to Regen', 'http://regen.com', 'active', '2026-06-16T12:00:00.000Z', '2026-06-16T12:00:00.000Z')
      `,
        )
        .run()
      const id = insertRes.lastInsertRowid

      const res = await request(app)
        .post(`/api/apps/${id}/trigger-token/regenerate`)
        .set('Cookie', sessionCookie)
        .send({})

      expect(res.status).toBe(200)
      expect(res.body.trigger_token).toBeDefined()
      expect(res.body.trigger_token).toMatch(/^tr_[0-9a-f]{32}$/)
    })

    it('returns 404 for a non-existent app', async () => {
      const res = await request(app)
        .post('/api/apps/999999/trigger-token/regenerate')
        .set('Cookie', sessionCookie)
        .send({})

      expect(res.status).toBe(404)
    })
  })

  describe('Default Storage Target API Integration', () => {
    function insertTarget(name: string, status: 'active' | 'inactive', deleted = false): number {
      const now = new Date().toISOString()
      const result = db
        .prepare(
          `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at)
        VALUES (?, 'local', ?, ?, ?, ?)
      `,
        )
        .run(name, status, now, now, deleted ? now : null)
      return result.lastInsertRowid as number
    }

    it('creates an app with valid default storage target ID', async () => {
      const targetId = insertTarget('Route Target 1', 'active')
      const res = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'App with Route Target',
        url: 'http://localhost:8080',
        status: 'active',
        default_storage_target_id: targetId,
      })

      expect(res.status).toBe(201)
      expect(res.body.default_storage_target_id).toBe(targetId)
      expect(res.body.default_storage_target).toEqual({
        name: 'Route Target 1',
        status: 'active',
      })
    })

    it('rejects creation with invalid default storage target ID', async () => {
      const inactiveId = insertTarget('Route Target Inactive', 'inactive')
      const res = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'App with Invalid Target',
        url: 'http://localhost:8080',
        status: 'active',
        default_storage_target_id: inactiveId,
      })

      expect(res.status).toBe(400)
    })

    it('updates default storage target ID', async () => {
      const targetId1 = insertTarget('Target A', 'active')
      const targetId2 = insertTarget('Target B', 'active')

      const createRes = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'App to Update Target',
        url: 'http://localhost:8080',
        status: 'active',
        default_storage_target_id: targetId1,
      })
      const appId = createRes.body.id

      const updateRes = await request(app)
        .put(`/api/apps/${appId}`)
        .set('Cookie', sessionCookie)
        .send({
          name: 'App to Update Target',
          url: 'http://localhost:8080',
          status: 'active',
          default_storage_target_id: targetId2,
        })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body.default_storage_target_id).toBe(targetId2)
      expect(updateRes.body.default_storage_target.name).toBe('Target B')
    })
  })

  describe('Backup Schedule API Integration', () => {
    it('creates an app with valid backup_schedule', async () => {
      const res = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Scheduled App',
        url: 'http://localhost:8080',
        status: 'active',
        backup_schedule: '0 2 * * *',
      })

      expect(res.status).toBe(201)
      expect(res.body.backup_schedule).toBe('0 2 * * *')
    })

    it('rejects creation with invalid backup_schedule', async () => {
      const res = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Bad Schedule App',
        url: 'http://localhost:8080',
        status: 'active',
        backup_schedule: 'not-a-cron',
      })

      expect(res.status).toBe(400)
    })

    it('updates backup_schedule via PUT', async () => {
      const createRes = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Update Schedule',
        url: 'http://localhost:8080',
        status: 'active',
        backup_schedule: '0 * * * *',
      })
      const appId = createRes.body.id

      const updateRes = await request(app)
        .put(`/api/apps/${appId}`)
        .set('Cookie', sessionCookie)
        .send({
          name: 'Update Schedule',
          url: 'http://localhost:8080',
          status: 'active',
          backup_schedule: '0 2 * * 0',
        })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body.backup_schedule).toBe('0 2 * * 0')
    })

    it('returns backup_schedule in GET response', async () => {
      const createRes = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Get Schedule',
        url: 'http://localhost:8080',
        status: 'active',
        backup_schedule: '30 4 * * *',
      })
      const appId = createRes.body.id

      const getRes = await request(app).get(`/api/apps/${appId}`).set('Cookie', sessionCookie)
      expect(getRes.status).toBe(200)
      expect(getRes.body.backup_schedule).toBe('30 4 * * *')
    })
  })

  describe('Verification Schedule API Integration', () => {
    it('creates an app with valid verification_schedule', async () => {
      const res = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Verification App',
        url: 'http://localhost:8080',
        status: 'active',
        verification_schedule: '0 2 * * *',
      })

      expect(res.status).toBe(201)
      expect(res.body.verification_schedule).toBe('0 2 * * *')
    })

    it('rejects creation with invalid verification_schedule', async () => {
      const res = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Bad Verification App',
        url: 'http://localhost:8080',
        status: 'active',
        verification_schedule: 'not-a-cron',
      })

      expect(res.status).toBe(400)
    })

    it('updates verification_schedule via PUT', async () => {
      const createRes = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Update Verification',
        url: 'http://localhost:8080',
        status: 'active',
        verification_schedule: '0 * * * *',
      })
      const appId = createRes.body.id

      const updateRes = await request(app)
        .put(`/api/apps/${appId}`)
        .set('Cookie', sessionCookie)
        .send({
          name: 'Update Verification',
          url: 'http://localhost:8080',
          status: 'active',
          verification_schedule: '0 2 * * 0',
        })

      expect(updateRes.status).toBe(200)
      expect(updateRes.body.verification_schedule).toBe('0 2 * * 0')
    })

    it('returns verification_schedule in GET response', async () => {
      const createRes = await request(app).post('/api/apps').set('Cookie', sessionCookie).send({
        name: 'Get Verification',
        url: 'http://localhost:8080',
        status: 'active',
        verification_schedule: '30 4 * * *',
      })
      const appId = createRes.body.id

      const getRes = await request(app).get(`/api/apps/${appId}`).set('Cookie', sessionCookie)
      expect(getRes.status).toBe(200)
      expect(getRes.body.verification_schedule).toBe('30 4 * * *')
    })
  })
})
