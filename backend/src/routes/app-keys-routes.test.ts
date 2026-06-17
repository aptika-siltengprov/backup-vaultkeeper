import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../services/auth-service.js'
import type { AppKeyRow } from '../types/index.js'

describe('App Keys API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-api-keys-${Date.now()}@mail.local`
    const { createUser } = await import('../services/auth-service.js')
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
    db.prepare('DELETE FROM app_keys').run()
    db.prepare('DELETE FROM apps').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).post('/api/apps/1/keys').send({ label: 'My Key' })

      expect(res.status).toBe(401)
    })
  })

  describe('POST /api/apps/:appId/keys', () => {
    it('returns 201 and creates a key on success', async () => {
      // Create a test app
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App For Key', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      const res = await request(app)
        .post(`/api/apps/${appId}/keys`)
        .set('Cookie', sessionCookie)
        .send({ label: 'My Active Key' })

      expect(res.status).toBe(201)
      const body = res.body as {
        id: number
        label: string
        key: string
        key_prefix: string
        created_at: string
      }
      expect(body.id).toBeDefined()
      expect(body.label).toBe('My Active Key')
      expect(body.key).toMatch(/^mw_[0-9a-f]{64}$/)
      expect(body.key_prefix).toBe(body.key.slice(0, 8))
      expect(body.created_at).toBeDefined()

      // Verify DB row exists
      const dbRow = db.prepare('SELECT * FROM app_keys WHERE id = ?').get(body.id) as
        | AppKeyRow
        | undefined
      expect(dbRow).toBeDefined()
      expect(dbRow!.label).toBe('My Active Key')
    })

    it('returns 404 if app does not exist', async () => {
      const res = await request(app)
        .post('/api/apps/99999/keys')
        .set('Cookie', sessionCookie)
        .send({ label: 'Key For Non-existent App' })

      expect(res.status).toBe(404)
    })

    it('returns 404 if app is soft-deleted', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at, deleted_at)
        VALUES ('Soft Deleted App', 'http://localhost:3000', 'active', 'now', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      const res = await request(app)
        .post(`/api/apps/${appId}/keys`)
        .set('Cookie', sessionCookie)
        .send({ label: 'Key For Deleted App' })

      expect(res.status).toBe(404)
    })

    it('returns 400 validation error if label is invalid (empty)', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('Some App', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      const res = await request(app)
        .post(`/api/apps/${appId}/keys`)
        .set('Cookie', sessionCookie)
        .send({ label: '   ' }) // Whitespace only

      expect(res.status).toBe(400)
      expect(res.body.status).toBe('error')
      expect(res.body.message).toContain('Validation failed')
      expect(res.body.fieldErrors.label).toBeDefined()
    })

    it('returns 400 validation error if label is a duplicate of active key', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App For Duplicate Key', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      // Create an active key manually
      db.prepare(
        `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
        VALUES (?, 'Dup Label', 'hash', 'pref', 'now')
      `,
      ).run(appId)

      const res = await request(app)
        .post(`/api/apps/${appId}/keys`)
        .set('Cookie', sessionCookie)
        .send({ label: 'Dup Label' })

      expect(res.status).toBe(400)
      expect(res.body.status).toBe('error')
      expect(res.body.message).toContain('unique')
      expect(res.body.fieldErrors.label).toBeDefined()
    })
  })
})
