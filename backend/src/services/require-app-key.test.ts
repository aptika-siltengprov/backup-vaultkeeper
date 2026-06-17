import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import express from 'express'
import { Router } from 'express'
import type { Express } from 'express'
import { db } from './auth-service.js'
import { createApp } from './apps-service.js'
import { createAppKey } from './app-keys-service.js'

describe('requireAppKey middleware', () => {
  let app: Express

  beforeAll(async () => {
    const { requireAppKey } = await import('./auth-service.js')
    const testRouter = Router()
    testRouter.get('/require-app-key', requireAppKey, (req, res) => {
      res.json({ appId: req.appId })
    })

    app = express()
    app.use(express.json())
    app.use('/api', testRouter)
  })

  beforeEach(() => {
    db.prepare('DELETE FROM app_keys').run()
    db.prepare('DELETE FROM apps').run()
  })

  describe('valid key', () => {
    it('allows request through with appId set on req', async () => {
      const appRecord = createApp({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(appRecord.id, 'Test Key')

      const res = await request(app)
        .get('/api/require-app-key')
        .set('Authorization', `Bearer ${key.key}`)

      expect(res.status).toBe(200)
      expect(res.body.appId).toBe(appRecord.id)
    })
  })

  describe('last_used_at', () => {
    it('updates last_used_at on successful authentication', async () => {
      const appRecord = createApp({
        name: 'Last Used App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(appRecord.id, 'Last Used Key')

      const before = db.prepare('SELECT last_used_at FROM app_keys WHERE id = ?').get(key.id) as {
        last_used_at: string | null
      }
      expect(before.last_used_at).toBeNull()

      await request(app).get('/api/require-app-key').set('Authorization', `Bearer ${key.key}`)

      const after = db.prepare('SELECT last_used_at FROM app_keys WHERE id = ?').get(key.id) as {
        last_used_at: string | null
      }
      expect(after.last_used_at).not.toBeNull()
      expect(() => new Date(after.last_used_at!)).not.toThrow()
    })
  })

  describe('auth header failures', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(app).get('/api/require-app-key')

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ message: 'Unauthorized' })
    })

    it('returns 401 when header does not start with Bearer', async () => {
      const res = await request(app)
        .get('/api/require-app-key')
        .set('Authorization', 'Basic somecreds')

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ message: 'Unauthorized' })
    })

    it('returns 401 when Bearer token is empty', async () => {
      const res = await request(app).get('/api/require-app-key').set('Authorization', 'Bearer ')

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ message: 'Unauthorized' })
    })
  })

  describe('token validation failures', () => {
    it('returns 401 when key hash does not match any row', async () => {
      const res = await request(app)
        .get('/api/require-app-key')
        .set('Authorization', 'Bearer mw_nonexistentkeyhash12345678901234567890')

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ message: 'Unauthorized' })
    })

    it('returns 401 when key has been revoked', async () => {
      const appRecord = createApp({
        name: 'Revoked Key App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(appRecord.id, 'Revocable Key')

      // Revoke the key
      db.prepare('UPDATE app_keys SET revoked_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        key.id,
      )

      const res = await request(app)
        .get('/api/require-app-key')
        .set('Authorization', `Bearer ${key.key}`)

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ message: 'Unauthorized' })
    })
  })

  describe('app validation failures', () => {
    it('returns 401 when the associated app is inactive', async () => {
      const appRecord = createApp({
        name: 'Inactive App',
        url: 'http://localhost:3000',
        status: 'inactive',
      })
      const key = createAppKey(appRecord.id, 'Key for Inactive App Wrong')

      const res = await request(app)
        .get('/api/require-app-key')
        .set('Authorization', `Bearer ${key.key}`)

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ message: 'Unauthorized' })
    })

    it('returns 401 when the associated app is soft-deleted', async () => {
      const appRecord = createApp({
        name: 'App To Delete',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(appRecord.id, 'Key for Deleted App')

      // Soft-delete the app
      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        appRecord.id,
      )

      const res = await request(app)
        .get('/api/require-app-key')
        .set('Authorization', `Bearer ${key.key}`)

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ message: 'Unauthorized' })
    })
  })
})
