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

    it('creates an S3 storage target successfully with masked secrets in response', async () => {
      const payload = {
        name: 'My S3 Target',
        type: 's3',
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_bucket: 'my-bucket',
        s3_access_key: 'MY_ACCESS_KEY',
        s3_secret_key: 'MY_SECRET_KEY',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe(payload.name)
      expect(res.body.type).toBe(payload.type)
      expect(res.body.s3_endpoint).toBe(payload.s3_endpoint)
      expect(res.body.s3_bucket).toBe(payload.s3_bucket)
      expect(res.body.s3_access_key).toBe('*********_KEY')
      expect(res.body.s3_secret_key).toBe('••••••••')
      expect(res.body.sftp_private_key).toBeUndefined()
    })

    it('creates an SFTP storage target successfully defaulting port to 22', async () => {
      const payload = {
        name: 'My SFTP Target',
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_username: 'backup_user',
        sftp_private_key:
          '-----BEGIN OPENSSH PRIVATE KEY-----\nblob\n-----END OPENSSH PRIVATE KEY-----',
        sftp_path: '/remote/path',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe(payload.name)
      expect(res.body.type).toBe(payload.type)
      expect(res.body.sftp_host).toBe(payload.sftp_host)
      expect(res.body.sftp_port).toBe(22)
      expect(res.body.sftp_private_key).toBe('-----BEGIN OPENSSH PRIVATE KEY-----...')
    })

    it('returns 400 when S3 required fields are missing', async () => {
      const payload = {
        name: 'Missing S3 Fields',
        type: 's3',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.s3_endpoint).toBeDefined()
      expect(res.body.fieldErrors.s3_bucket).toBeDefined()
      expect(res.body.fieldErrors.s3_access_key).toBeDefined()
      expect(res.body.fieldErrors.s3_secret_key).toBeDefined()
    })

    it('returns 400 when SFTP required fields are missing', async () => {
      const payload = {
        name: 'Missing SFTP Fields',
        type: 'sftp',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.sftp_host).toBeDefined()
      expect(res.body.fieldErrors.sftp_username).toBeDefined()
      expect(res.body.fieldErrors.sftp_private_key).toBeDefined()
      expect(res.body.fieldErrors.sftp_path).toBeDefined()
    })
  })
})
