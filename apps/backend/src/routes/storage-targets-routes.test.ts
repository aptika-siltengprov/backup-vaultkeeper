import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import type { StorageTargetResponse } from '../modules/backup/index.js'

describe('Storage Targets API Endpoints', () => {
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
    db.prepare('DELETE FROM projects').run()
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

    it('returns 401 for GET /api/storage-targets/:id when unauthenticated', async () => {
      const res = await request(app).get('/api/storage-targets/1')
      expect(res.status).toBe(401)
    })

    it('returns 401 for PUT /api/storage-targets/:id when unauthenticated', async () => {
      const res = await request(app).put('/api/storage-targets/1').send({ name: 'x' })
      expect(res.status).toBe(401)
    })

    it('returns 401 for DELETE /api/storage-targets/:id when unauthenticated', async () => {
      const res = await request(app).delete('/api/storage-targets/1')
      expect(res.status).toBe(401)
    })

    it('returns 401 for POST /api/storage-targets/:id/test when unauthenticated', async () => {
      const res = await request(app).post('/api/storage-targets/1/test')
      expect(res.status).toBe(401)
    })
  })

  describe('GET /api/storage-targets', () => {
    it('returns 200 with empty list when no targets exist', async () => {
      // Act
      const res = await request(app)
        .get('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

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

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_password, sftp_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'SFTP Active',
        'sftp',
        'active',
        now,
        now,
        'sftp.example.com',
        22,
        'ssh-user',
        'ssh-private-key-content',
        'ssh-password-content',
        '/remote/path',
      )

      // Act
      const res = await request(app)
        .get('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      // Assert
      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(3)

      const s3Target = (res.body as StorageTargetResponse[]).find((t) => t.type === 's3')
      expect(s3Target).toBeDefined()
      expect(s3Target!.name).toBe('S3 Active')
      expect(s3Target!.s3_endpoint).toBe('https://s3.amazonaws.com')
      expect(s3Target!.s3_access_key).toBeUndefined()
      expect(s3Target!.s3_secret_key).toBeUndefined()

      const localTarget = (res.body as StorageTargetResponse[]).find((t) => t.type === 'local')
      expect(localTarget).toBeDefined()
      expect(localTarget!.name).toBe('Local Active')
      expect(localTarget!.local_path).toBe('/tmp/active')

      const sftpTarget = (res.body as StorageTargetResponse[]).find((t) => t.type === 'sftp')
      expect(sftpTarget).toBeDefined()
      expect(sftpTarget!.name).toBe('SFTP Active')
      expect(sftpTarget!.sftp_private_key).toBeUndefined()
      expect(sftpTarget!.sftp_password).toBeUndefined()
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
      const res = await request(app)
        .get('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      // Assert
      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(1)
      expect(res.body[0].name).toBe('Local Active')
    })
  })

  describe('GET /api/storage-targets/:id', () => {
    it('returns 200 with target and masked secrets for S3 type', async () => {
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
        'S3 Detail',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'us-east-1',
        'my-bucket',
        'MY_ACCESS_KEY_123',
        'MY_SECRET_KEY_XYZ',
        'prefix/',
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('S3 Detail') as any

      // Act
      const res = await request(app)
        .get(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      // Assert
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(target.id)
      expect(res.body.name).toBe('S3 Detail')
      expect(res.body.type).toBe('s3')
      expect(res.body.s3_access_key).toBe('*************_123')
      expect(res.body.s3_secret_key).toBe('••••••••')
      expect(res.body.s3_endpoint).toBe('https://s3.amazonaws.com')
    })

    it('returns 404 for soft-deleted target', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      ).run('Deleted Target', 'local', 'inactive', now, now, now, '/tmp/deleted')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Deleted Target') as any

      // Act
      const res = await request(app)
        .get(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      // Assert
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })

    it('returns 404 for non-existent target', async () => {
      // Act
      const res = await request(app)
        .get('/api/storage-targets/99999')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      // Assert
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })

    it('returns 200 with masked private key and password for SFTP type', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_password, sftp_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'SFTP Detail',
        'sftp',
        'active',
        now,
        now,
        'sftp.example.com',
        22,
        'backup_user',
        '-----BEGIN OPENSSH PRIVATE KEY-----\nblobcontent\n-----END OPENSSH PRIVATE KEY-----',
        'my-sftp-password',
        '/remote/path',
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('SFTP Detail') as any

      // Act
      const res = await request(app)
        .get(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      // Assert
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(target.id)
      expect(res.body.type).toBe('sftp')
      expect(res.body.sftp_private_key).toBe('-----BEGIN OPENSSH PRIVATE KEY-----...')
      expect(res.body.sftp_password).toBe('••••••••')
      expect(res.body.s3_access_key).toBeUndefined()
    })
  })
})
