import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'

describe('Storage Targets API Endpoints', () => {
  let app: any
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-api-${Date.now()}@mail.local`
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
    db.prepare('DELETE FROM storage_targets').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 for GET /api/storage-targets when unauthenticated', async () => {
      // Act
      const res = await request(app).get('/api/storage-targets')

      // Assert
      expect(res.status).toBe(401)
    })
  })

  describe('GET /api/storage-targets', () => {
    it('returns 200 with empty list when no targets exist', async () => {
      // Act
      const res = await request(app).get('/api/storage-targets').set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(200)
      expect(res.body).toEqual([])
    })

    it('returns 200 with all non-deleted targets with secrets omitted', async () => {
      // Arrange
      const now = new Date().toISOString()

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'S3 Active',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'us-east-1',
        'my-bucket',
        'secret-access-key',
        'secret-secret-key',
        'prefix/',
      )

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at, local_path
        ) VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Local Active', 'local', 'active', now, now, '/tmp/active')

      // Act
      const res = await request(app).get('/api/storage-targets').set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(2)

      const s3Target = res.body.find((t: any) => t.type === 's3')
      expect(s3Target).toBeDefined()
      expect(s3Target.name).toBe('S3 Active')
      expect(s3Target.s3_endpoint).toBe('https://s3.amazonaws.com')
      expect(s3Target.s3_access_key).toBeUndefined()
      expect(s3Target.s3_secret_key).toBeUndefined()

      const localTarget = res.body.find((t: any) => t.type === 'local')
      expect(localTarget).toBeDefined()
      expect(localTarget.name).toBe('Local Active')
      expect(localTarget.local_path).toBe('/tmp/active')
    })

    it('excludes soft-deleted targets', async () => {
      // Arrange
      const now = new Date().toISOString()

      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Local Active', 'local', 'active', now, now, '/tmp/active')

      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      ).run('Local Deleted', 'local', 'inactive', now, now, now, '/tmp/deleted')

      // Act
      const res = await request(app).get('/api/storage-targets').set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(1)
      expect(res.body[0].name).toBe('Local Active')
    })
  })
})
