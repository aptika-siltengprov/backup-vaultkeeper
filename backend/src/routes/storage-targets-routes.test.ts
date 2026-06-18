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

    it('returns 401 for POST /api/storage-targets when unauthenticated', async () => {
      // Act
      const res = await request(app).post('/api/storage-targets').send({
        name: 'Unauth Target',
        type: 'local',
        local_path: '/tmp/unauth',
      })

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

  describe('POST /api/storage-targets', () => {
    it('creates a local storage target successfully', async () => {
      // Arrange
      const payload = {
        name: 'Local Target Test',
        type: 'local',
        description: 'Testing local target creation',
        status: 'active',
        local_path: '/tmp/test-local-target',
      }

      // Act
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      // Assert
      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe(payload.name)
      expect(res.body.type).toBe(payload.type)
      expect(res.body.local_path).toBe(payload.local_path)
      expect(res.body.created_at).toBeDefined()
      expect(res.body.updated_at).toBeDefined()
      expect(res.body.deleted_at).toBeNull()

      // Verify omitted secrets
      expect(res.body.s3_access_key).toBeUndefined()
      expect(res.body.s3_secret_key).toBeUndefined()
      expect(res.body.sftp_private_key).toBeUndefined()
    })

    it('returns 400 when creating a storage target with a duplicate name', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Duplicate Name Target', 'local', 'active', now, now, '/tmp/first')

      const payload = {
        name: 'Duplicate Name Target',
        type: 'local',
        local_path: '/tmp/second',
      }

      // Act
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      // Assert
      expect(res.status).toBe(400)
      expect(res.body.message).toMatch(/unique|duplicate/i)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.name).toContain('Storage target name must be unique')
    })

    it('allows creating a storage target with a name that only duplicates a soft-deleted target', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      ).run('Deleted Target', 'local', 'inactive', now, now, now, '/tmp/deleted')

      const payload = {
        name: 'Deleted Target',
        type: 'local',
        local_path: '/tmp/new-active',
      }

      // Act
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      // Assert
      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe(payload.name)
    })

    it('returns 400 when local_path is missing for local type', async () => {
      const payload = {
        name: 'No Path Target',
        type: 'local',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.local_path).toContain('local_path is required for local type')
    })

    it('returns 400 when local_path is an empty string for local type', async () => {
      const payload = {
        name: 'Empty Path Target',
        type: 'local',
        local_path: '   ',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.local_path).toContain('local_path is required for local type')
    })

    it('returns 400 when type is s3 or sftp (not supported in this slice)', async () => {
      const payloadS3 = {
        name: 'S3 Target Unsupported',
        type: 's3',
      }

      const resS3 = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payloadS3)

      expect(resS3.status).toBe(400)
      expect(resS3.body.fieldErrors).toBeDefined()
      expect(resS3.body.fieldErrors.type).toContain("Type 's3' is not yet supported")

      const payloadSFTP = {
        name: 'SFTP Target Unsupported',
        type: 'sftp',
      }

      const resSFTP = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payloadSFTP)

      expect(resSFTP.status).toBe(400)
      expect(resSFTP.body.fieldErrors).toBeDefined()
      expect(resSFTP.body.fieldErrors.type).toContain("Type 'sftp' is not yet supported")
    })
  })
})
