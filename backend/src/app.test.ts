import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { app } from './app.js'

const testDbDir = path.resolve(process.cwd(), 'data')

describe('Express app integration', () => {
  describe('GET /api/health', () => {
    it('returns 200 with status ok', async () => {
      const res = await request(app).get('/api/health')
      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('status', 'ok')
      expect(res.body).toHaveProperty('uptime')
      expect(res.body).toHaveProperty('timestamp')
    })
  })

  describe('GET /api/auth/config', () => {
    it('returns 200 with current auth mode', async () => {
      const res = await request(app).get('/api/auth/config')
      expect(res.status).toBe(200)
      expect(res.body).toHaveProperty('mode')
      expect(res.body.mode).toBe('password')
    })
  })

  describe('GET /api/auth/ok', () => {
    it('responds successfully (Better Auth health check)', async () => {
      const res = await request(app).get('/api/auth/ok')
      expect(res.status).toBe(200)
    })
  })

  describe('CORS credentials', () => {
    it('includes Access-Control-Allow-Credentials header', async () => {
      const res = await request(app).options('/api/health').set('Origin', 'http://localhost:5173')
      expect(res.headers['access-control-allow-credentials']).toBe('true')
    })
  })

  describe('unknown routes', () => {
    it('returns 404 for non-existent routes', async () => {
      const res = await request(app).get('/api/nonexistent')
      expect(res.status).toBe(404)
      expect(res.body).toHaveProperty('status', 'error')
    })
  })
})

describe('SQLite database', () => {
  it('auth.db file exists in data directory after setup', () => {
    const dbPath = path.join(testDbDir, 'auth.db')
    expect(fs.existsSync(dbPath)).toBe(true)
  })

  it('has core Better Auth tables', () => {
    const db = new Database(path.join(testDbDir, 'auth.db'))
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((r: any) => r.name)
    db.close()

    expect(tables).toContain('user')
    expect(tables).toContain('session')
    expect(tables).toContain('account')
    expect(tables).toContain('verification')
  })
})

describe('Owner auto-seeding', () => {
  beforeAll(async () => {
    const { seedOwner } = await import('./services/seed-service.js')
    await seedOwner()
  })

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
    const { seedOwner } = await import('./services/seed-service.js')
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
