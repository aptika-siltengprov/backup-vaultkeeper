import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../services/auth-service.js'
import type { AppKeyRow, AppKeyMetadataResponse, GlobalAppKeyResponse } from '../types/index.js'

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

  describe('GET /api/apps/:appId/keys', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/apps/1/keys')
      expect(res.status).toBe(401)
    })

    it('returns 404 if app does not exist', async () => {
      const res = await request(app).get('/api/apps/99999/keys').set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 404 if app is soft-deleted', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at, deleted_at)
        VALUES ('Deleted App for Route', 'http://localhost:3000', 'active', 'now', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      const res = await request(app).get(`/api/apps/${appId}/keys`).set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 200 and keys metadata list (no raw key, no key_hash)', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App For Route List', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      // Create two keys
      db.prepare(
        `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
        VALUES (?, 'Route Key A', 'hasha', 'prefa', '2026-06-17T10:00:00.000Z'),
               (?, 'Route Key B', 'hashb', 'prefb', '2026-06-17T11:00:00.000Z')
      `,
      ).run(appId, appId)

      const res = await request(app).get(`/api/apps/${appId}/keys`).set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      const keys = res.body as AppKeyMetadataResponse[]
      expect(keys).toHaveLength(2)

      const keyA = keys.find((k) => k.label === 'Route Key A')
      expect(keyA).toBeDefined()
      expect(keyA!.id).toBeDefined()
      expect(keyA!.key_prefix).toBe('prefa')
      expect(keyA).not.toHaveProperty('key')
      expect(keyA).not.toHaveProperty('key_hash')
    })
  })

  describe('DELETE /api/apps/:appId/keys/:keyId', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).delete('/api/apps/1/keys/1')
      expect(res.status).toBe(401)
    })

    it('returns 404 if app does not exist', async () => {
      const res = await request(app).delete('/api/apps/99999/keys/1').set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 404 if app is soft-deleted', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at, deleted_at)
        VALUES ('Deleted App for Del Route', 'http://localhost:3000', 'active', 'now', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      const res = await request(app)
        .delete(`/api/apps/${appId}/keys/1`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 404 if key does not exist', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App For Route Del Missing', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      const res = await request(app)
        .delete(`/api/apps/${appId}/keys/99999`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 404 if key belongs to a different app', async () => {
      const app1Res = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App Del 1', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId1 = app1Res.lastInsertRowid

      const app2Res = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App Del 2', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId2 = app2Res.lastInsertRowid

      const keyRes = db
        .prepare(
          `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
        VALUES (?, 'Key belonging to app 2', 'hashapp2', 'prefapp2', 'now')
      `,
        )
        .run(appId2)
      const keyId = keyRes.lastInsertRowid

      // Try deleting keyId under appId1 route
      const res = await request(app)
        .delete(`/api/apps/${appId1}/keys/${keyId}`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 204 and revokes key successfully', async () => {
      const insertRes = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('App For Route Del Success', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId = insertRes.lastInsertRowid

      const keyRes = db
        .prepare(
          `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
        VALUES (?, 'Key to revoke', 'hashrevoke', 'prefrev', 'now')
      `,
        )
        .run(appId)
      const keyId = keyRes.lastInsertRowid

      const res = await request(app)
        .delete(`/api/apps/${appId}/keys/${keyId}`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(204)

      // Verify db is updated
      const dbRow = db.prepare('SELECT revoked_at FROM app_keys WHERE id = ?').get(keyId) as {
        revoked_at: string | null
      }
      expect(dbRow.revoked_at).not.toBeNull()
    })
  })

  describe('GET /api/app-keys', () => {
    it('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/app-keys')
      expect(res.status).toBe(401)
    })

    it('returns 200 with all keys joined with app name (ignoring keys of deleted apps)', async () => {
      const app1Res = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at)
        VALUES ('Active App 1', 'http://localhost:3000', 'active', 'now', 'now')
      `,
        )
        .run()
      const appId1 = app1Res.lastInsertRowid

      const app2Res = db
        .prepare(
          `
        INSERT INTO apps (name, url, status, created_at, updated_at, deleted_at)
        VALUES ('Deleted App 2', 'http://localhost:3000', 'active', 'now', 'now', 'now')
      `,
        )
        .run()
      const appId2 = app2Res.lastInsertRowid

      // Create a key for each app
      db.prepare(
        `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
        VALUES (?, 'Active Key 1', 'hashactive1', 'prefactive1', '2026-06-17T10:00:00.000Z'),
               (?, 'Deleted Key 2', 'hashdeleted2', 'prefdeleted2', '2026-06-17T11:00:00.000Z')
      `,
      ).run(appId1, appId2)

      const res = await request(app).get('/api/app-keys').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      const keys = res.body as GlobalAppKeyResponse[]
      expect(keys).toHaveLength(1)
      expect(keys[0].label).toBe('Active Key 1')
      expect(keys[0].app_name).toBe('Active App 1')
      expect(keys[0].app_id).toBe(Number(appId1))
      expect(keys[0]).not.toHaveProperty('key')
      expect(keys[0]).not.toHaveProperty('key_hash')
    })
  })
})
