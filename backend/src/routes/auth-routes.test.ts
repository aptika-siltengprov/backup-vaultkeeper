import { vi, describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import Database from 'better-sqlite3'
import path from 'node:path'

vi.mock('../config/index.js', async (importOriginal) => {
  const { makeConfigOverride } = await import('../test-utils/build-app.js')
  return makeConfigOverride('password', await importOriginal())
})

const testDbDir = path.resolve(process.cwd(), 'data')

describe('Auth routes — password mode', () => {
  let app: any

  beforeAll(async () => {
    const { buildApp } = await import('../test-utils/build-app.js')
    app = await buildApp()
    const { seedOwner } = await import('../services/seed-service.js')
    await seedOwner()
  })

  describe('GET /api/auth/config', () => {
    it('returns 200 with mode: password', async () => {
      const res = await request(app).get('/api/auth/config')
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ mode: 'password' })
    })
  })

  describe('GET /api/auth/ok', () => {
    it('responds successfully (Better Auth health check)', async () => {
      const res = await request(app).get('/api/auth/ok')
      expect(res.status).toBe(200)
    })
  })

  describe('Owner auto-seeding', () => {
    it('owner account exists in database after seeding', async () => {
      const dbPath = path.join(testDbDir, 'auth.db')
      const db = new Database(dbPath)
      const owner = db
        .prepare('SELECT id, email, name FROM user WHERE email = ?')
        .get('owner@mail.local') as any
      db.close()

      expect(owner).toBeDefined()
      expect(owner.email).toBe('owner@mail.local')
      expect(owner.name).toBe('Owner')
    })

    it('owner can sign in via Better Auth API', async () => {
      const res = await request(app)
        .post('/api/auth/sign-in/email')
        .send({ email: 'owner@mail.local', password: 'test-owner-password' })

      expect(res.status).toBe(200)
      expect(res.body.user.email).toBe('owner@mail.local')
    })

    it('returns error for wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/sign-in/email')
        .send({ email: 'owner@mail.local', password: 'wrong-password' })

      expect(res.status).not.toBe(200)
      expect(res.body).toHaveProperty('message')
    })

    it('re-seeding does not create a duplicate owner', async () => {
      const { seedOwner } = await import('../services/seed-service.js')
      await seedOwner()

      const dbPath = path.join(testDbDir, 'auth.db')
      const db = new Database(dbPath)
      const count = db
        .prepare('SELECT COUNT(*) as cnt FROM user WHERE email = ?')
        .get('owner@mail.local') as any
      db.close()

      expect(count.cnt).toBe(1)
    })
  })
})
