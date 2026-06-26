import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import type { StorageTargetResponse } from '../types/index.js'
import { encrypt, decrypt } from '../utils/encryption.js'
import { config } from '../config/index.js'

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
    db.prepare('DELETE FROM apps').run()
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
      const res = await request(app).get('/api/storage-targets').set('Cookie', sessionCookie)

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
      const res = await request(app).get('/api/storage-targets').set('Cookie', sessionCookie)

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

      // Assert
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })

    it('returns 404 for non-existent target', async () => {
      // Act
      const res = await request(app).get('/api/storage-targets/99999').set('Cookie', sessionCookie)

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

      // Assert
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(target.id)
      expect(res.body.type).toBe('sftp')
      expect(res.body.sftp_private_key).toBe('-----BEGIN OPENSSH PRIVATE KEY-----...')
      expect(res.body.sftp_password).toBe('••••••••')
      expect(res.body.s3_access_key).toBeUndefined()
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

    it('creates an SFTP storage target successfully with password only', async () => {
      const payload = {
        name: 'My SFTP Password Target',
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_username: 'backup_user',
        sftp_password: 'super-secret-password-123',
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
      expect(res.body.sftp_password).toBe('••••••••')
      expect(res.body.sftp_private_key).toBeUndefined()
    })

    it('creates an SFTP storage target successfully with both password and private key', async () => {
      const payload = {
        name: 'My SFTP Dual Auth Target',
        type: 'sftp',
        sftp_host: 'sftp.example.com',
        sftp_username: 'backup_user',
        sftp_private_key:
          '-----BEGIN OPENSSH PRIVATE KEY-----\nblob\n-----END OPENSSH PRIVATE KEY-----',
        sftp_password: 'super-secret-password-123',
        sftp_path: '/remote/path',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send(payload)

      expect(res.status).toBe(201)
      expect(res.body.sftp_private_key).toBe('-----BEGIN OPENSSH PRIVATE KEY-----...')
      expect(res.body.sftp_password).toBe('••••••••')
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
      expect(res.body.fieldErrors.sftp_private_key).toContain(
        'At least one of sftp_private_key or sftp_password is required',
      )
      expect(res.body.fieldErrors.sftp_path).toBeDefined()
    })
  })

  describe('PUT /api/storage-targets/:id', () => {
    it('updates non-secret fields on a local target', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Original Name', 'local', 'active', now, now, '/tmp/original')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Original Name') as any

      // Act
      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .send({
          name: 'Updated Name',
          description: 'Updated description',
          status: 'inactive',
        })

      // Assert
      expect(res.status).toBe(200)
      expect(res.body.id).toBe(target.id)
      expect(res.body.name).toBe('Updated Name')
      expect(res.body.description).toBe('Updated description')
      expect(res.body.status).toBe('inactive')
      // Unchanged fields should persist
      expect(res.body.local_path).toBe('/tmp/original')
      expect(res.body.type).toBe('local')
    })

    it('preserves secrets when blank/omitted in the request', async () => {
      // Arrange
      const now = new Date().toISOString()
      const encryptedAccess = encrypt('original-access-key', config.betterAuthSecret)
      const encryptedSecret = encrypt('original-secret-key', config.betterAuthSecret)

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_bucket, s3_access_key, s3_secret_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'S3 Secret Preserve',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'my-bucket',
        encryptedAccess,
        encryptedSecret,
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('S3 Secret Preserve') as any

      // Act — update name only, omit secrets
      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Renamed S3' })

      // Assert — secrets unchanged
      expect(res.status).toBe(200)
      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as any
      expect(row.s3_access_key).toBe(encryptedAccess)
      expect(row.s3_secret_key).toBe(encryptedSecret)
      expect(row.name).toBe('Renamed S3')

      // SFTP target secrets preservation test
      const encryptedPrivKey = encrypt('old-private-key', config.betterAuthSecret)
      const encryptedPassword = encrypt('old-password', config.betterAuthSecret)

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          sftp_host, sftp_username, sftp_private_key, sftp_password, sftp_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'SFTP Secret Preserve',
        'sftp',
        'active',
        now,
        now,
        'sftp.example.com',
        'user',
        encryptedPrivKey,
        encryptedPassword,
        '/path',
      )

      const sftpTarget = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('SFTP Secret Preserve') as any

      const sftpRes = await request(app)
        .put(`/api/storage-targets/${sftpTarget.id}`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Renamed SFTP', sftp_private_key: '', sftp_password: '   ' })

      expect(sftpRes.status).toBe(200)
      const sftpRow = db
        .prepare('SELECT * FROM storage_targets WHERE id = ?')
        .get(sftpTarget.id) as any
      expect(sftpRow.sftp_private_key).toBe(encryptedPrivKey)
      expect(sftpRow.sftp_password).toBe(encryptedPassword)
      expect(sftpRow.name).toBe('Renamed SFTP')
    })

    it('overwrites secrets when new value provided', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_bucket, s3_access_key, s3_secret_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'S3 Secret Overwrite',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'my-bucket',
        'old-key',
        'old-secret',
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('S3 Secret Overwrite') as any

      // Act — update secrets
      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .send({ s3_access_key: 'new-key', s3_secret_key: 'new-secret' })

      // Assert
      expect(res.status).toBe(200)
      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as any
      expect(row.s3_access_key).not.toBe('new-key')
      expect(row.s3_secret_key).not.toBe('new-secret')
      expect(decrypt(row.s3_access_key, config.betterAuthSecret)).toBe('new-key')
      expect(decrypt(row.s3_secret_key, config.betterAuthSecret)).toBe('new-secret')

      // SFTP target secrets overwrite test
      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          sftp_host, sftp_username, sftp_private_key, sftp_password, sftp_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'SFTP Secret Overwrite',
        'sftp',
        'active',
        now,
        now,
        'sftp.example.com',
        'user',
        'old-private-key',
        'old-password',
        '/path',
      )

      const sftpTarget = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('SFTP Secret Overwrite') as any

      const sftpRes = await request(app)
        .put(`/api/storage-targets/${sftpTarget.id}`)
        .set('Cookie', sessionCookie)
        .send({ sftp_private_key: 'new-private-key', sftp_password: 'new-password' })

      expect(sftpRes.status).toBe(200)
      const sftpRow = db
        .prepare('SELECT * FROM storage_targets WHERE id = ?')
        .get(sftpTarget.id) as any
      expect(sftpRow.sftp_private_key).not.toBe('new-private-key')
      expect(sftpRow.sftp_password).not.toBe('new-password')
      expect(decrypt(sftpRow.sftp_private_key, config.betterAuthSecret)).toBe('new-private-key')
      expect(decrypt(sftpRow.sftp_password, config.betterAuthSecret)).toBe('new-password')
    })

    it('rejects type change with 400', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Local Target', 'local', 'active', now, now, '/tmp/local')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Local Target') as any

      // Act — try to change type to s3
      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .send({ type: 's3' })

      // Assert
      expect(res.status).toBe(400)
      expect(res.body.fieldErrors.type).toContain('Storage target type cannot be changed')
    })

    it('enforces name uniqueness excluding self', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Target A', 'local', 'active', now, now, '/tmp/a')

      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Target B', 'local', 'active', now, now, '/tmp/b')

      const targetA = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Target A') as any

      // Act — try to rename A to B's name
      const res = await request(app)
        .put(`/api/storage-targets/${targetA.id}`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Target B' })

      // Assert
      expect(res.status).toBe(400)
      expect(res.body.fieldErrors.name).toContain('Storage target name must be unique')
    })

    it('sets updated_at to a newer timestamp', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Time Test', 'local', 'active', now, now, '/tmp/time')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Time Test') as any

      await new Promise((r) => setTimeout(r, 10))

      // Act
      const res = await request(app)
        .put(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)
        .send({ name: 'Time Test Updated' })

      // Assert
      expect(res.status).toBe(200)
      expect(new Date(res.body.updated_at).getTime()).toBeGreaterThan(new Date(now).getTime())
    })

    it('returns 404 when updating a non-existent target', async () => {
      // Act
      const res = await request(app)
        .put('/api/storage-targets/99999')
        .set('Cookie', sessionCookie)
        .send({ name: 'Ghost' })

      // Assert
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })
  })

  describe('DELETE /api/storage-targets/:id', () => {
    it('soft-deletes target setting deleted_at and status=inactive, returns 204', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Delete Me', 'local', 'active', now, now, '/tmp/delete-me')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Delete Me') as any

      // Act
      const res = await request(app)
        .delete(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(204)

      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as any
      expect(row.deleted_at).not.toBeNull()
      expect(row.status).toBe('inactive')
    })

    it('preserves secrets in DB after delete', async () => {
      // Arrange
      const now = new Date().toISOString()
      const encryptedAccess = encrypt('keep-my-access-key', config.betterAuthSecret)
      const encryptedSecret = encrypt('keep-my-secret-key', config.betterAuthSecret)

      db.prepare(
        `
        INSERT INTO storage_targets (
          name, type, status, created_at, updated_at,
          s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      ).run(
        'S3 Secret Keep',
        's3',
        'active',
        now,
        now,
        'https://s3.amazonaws.com',
        'us-east-1',
        'my-bucket',
        encryptedAccess,
        encryptedSecret,
        'prefix/',
      )

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('S3 Secret Keep') as any

      // Act
      await request(app).delete(`/api/storage-targets/${target.id}`).set('Cookie', sessionCookie)

      // Assert
      const row = db.prepare('SELECT * FROM storage_targets WHERE id = ?').get(target.id) as any
      expect(row.s3_access_key).toBe(encryptedAccess)
      expect(row.s3_secret_key).toBe(encryptedSecret)
      expect(row.deleted_at).not.toBeNull()
      expect(row.status).toBe('inactive')
    })

    it('returns 404 for non-existent target', async () => {
      // Act
      const res = await request(app)
        .delete('/api/storage-targets/99999')
        .set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })

    it('returns 404 for already-deleted target', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      ).run('Already Deleted', 'local', 'inactive', now, now, now, '/tmp/deleted')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Already Deleted') as any

      // Act
      const res = await request(app)
        .delete(`/api/storage-targets/${target.id}`)
        .set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Storage target not found')
    })

    it('excludes deleted target from GET list', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Will Be Deleted', 'local', 'active', now, now, '/tmp/will-delete')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Will Be Deleted') as any

      // Act
      await request(app).delete(`/api/storage-targets/${target.id}`).set('Cookie', sessionCookie)

      // Assert
      const listRes = await request(app).get('/api/storage-targets').set('Cookie', sessionCookie)

      expect(listRes.status).toBe(200)
      const names = (listRes.body as StorageTargetResponse[]).map((t) => t.name)
      expect(names).not.toContain('Will Be Deleted')
    })

    it('allows name reuse after delete', async () => {
      // Arrange
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Reusable Name', 'local', 'active', now, now, '/tmp/reusable')

      const target = db
        .prepare('SELECT id FROM storage_targets WHERE name = ?')
        .get('Reusable Name') as any

      // Act — delete then create with same name
      await request(app).delete(`/api/storage-targets/${target.id}`).set('Cookie', sessionCookie)

      const createRes = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .send({
          name: 'Reusable Name',
          type: 'local',
          local_path: '/tmp/reborn',
        })

      // Assert
      expect(createRes.status).toBe(201)
      expect(createRes.body.name).toBe('Reusable Name')
    })
  })

  describe('POST /api/storage-targets/:id/test', () => {
    it('returns 200 with success for local target pointing to a writable path', async () => {
      // Arrange
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Test Target', 'local', 'active', now, now, '/tmp')

      // Act
      const res = await request(app)
        .post(`/api/storage-targets/${lastInsertRowid}/test`)
        .set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(200)
      expect(res.body).toEqual({
        success: true,
        message: "Connected to local path '/tmp'",
      })
    })

    it('returns 200 with success: false for local target pointing to a non-existent path', async () => {
      // Arrange
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Test Target Bad Path', 'local', 'active', now, now, '/nonexistent-path-for-testing')

      // Act
      const res = await request(app)
        .post(`/api/storage-targets/${lastInsertRowid}/test`)
        .set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(200)
      expect(res.body).toEqual({
        success: false,
        error: "Local: path '/nonexistent-path-for-testing' does not exist",
      })
    })

    it('returns 404 for non-existent target', async () => {
      // Act
      const res = await request(app)
        .post('/api/storage-targets/9999/test')
        .set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(404)
    })

    it('returns 404 for soft-deleted target', async () => {
      // Arrange
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('Deleted Target', 'local', 'inactive', now, now, now, '/tmp/deleted')

      // Act
      const res = await request(app)
        .post(`/api/storage-targets/${lastInsertRowid}/test`)
        .set('Cookie', sessionCookie)

      // Assert
      expect(res.status).toBe(404)
    })
  })

  describe('GET /api/storage-targets/:id/credentials', () => {
    let appKey: string
    let appId: number

    beforeEach(async () => {
      // Create active App and App Key
      const { createApp } = await import('../services/apps-service.js')
      const { createAppKey } = await import('../services/app-keys-service.js')

      const appRecord = createApp({
        name: 'Credential Fetch App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      appId = appRecord.id

      const key = createAppKey(appId, 'Cred Fetch Key')
      appKey = key.key
    })

    it('returns 401/Unauthorized when no App Key is provided', async () => {
      const res = await request(app).get('/api/storage-targets/1/credentials')
      expect(res.status).toBe(401)
    })

    it('returns 401/Unauthorized when invalid App Key is provided', async () => {
      const res = await request(app)
        .get('/api/storage-targets/1/credentials')
        .set('Authorization', 'Bearer invalidkey123')
      expect(res.status).toBe(401)
    })

    it('returns unmasked S3 target credentials', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (
            name, type, status, created_at, updated_at,
            s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          'S3 Route Target',
          's3',
          'active',
          now,
          now,
          'https://s3.amazonaws.com',
          'us-east-1',
          'route-bucket',
          'access-key-plain',
          'secret-key-plain',
          'path-plain/',
        )

      const res = await request(app)
        .get(`/api/storage-targets/${lastInsertRowid}/credentials`)
        .set('Authorization', `Bearer ${appKey}`)

      expect(res.status).toBe(200)
      expect(res.body.type).toBe('s3')
      expect(res.body.s3_access_key).toBe('access-key-plain')
      expect(res.body.s3_secret_key).toBe('secret-key-plain')
      expect(res.body.s3_endpoint).toBe('https://s3.amazonaws.com')
      expect(res.body).not.toHaveProperty('sftp_password')
    })

    it('returns 404 for soft-deleted target', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('Soft Deleted Target Route', 'local', 'inactive', now, now, now, '/var/backups')

      const res = await request(app)
        .get(`/api/storage-targets/${lastInsertRowid}/credentials`)
        .set('Authorization', `Bearer ${appKey}`)

      expect(res.status).toBe(404)
    })

    it('returns 400 when job_id references a job with a different storage target', async () => {
      const now = new Date().toISOString()

      // Insert two storage targets
      const { lastInsertRowid: targetAId } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Target A', 'local', 'active', now, now, '/var/backups/a')

      const { lastInsertRowid: targetBId } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Target B', 'local', 'active', now, now, '/var/backups/b')

      // Create job referencing Target A
      const { createJob } = await import('../services/backup-jobs-service.js')
      const job = createJob({
        app_id: appId,
        storage_target_id: Number(targetAId),
        triggered_by: 'manual',
        status: 'triggered',
      })

      // Act — request credentials for Target B with job_id referencing Target A
      const res = await request(app)
        .get(`/api/storage-targets/${targetBId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      // Assert
      expect(res.status).toBe(400)
    })

    it('returns 403 when job_id references a job belonging to a different app', async () => {
      // Arrange — create App B with its own job
      const { createApp } = await import('../services/apps-service.js')
      const { createAppKey } = await import('../services/app-keys-service.js')

      const appB = createApp({
        name: 'Credential Fetch App B',
        url: 'http://localhost:3001',
        status: 'active',
      })
      createAppKey(appB.id, 'App B Key')

      const now = new Date().toISOString()
      const { lastInsertRowid: targetId } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Shared Target', 'local', 'active', now, now, '/var/backups')

      const { createJob } = await import('../services/backup-jobs-service.js')
      const jobB = createJob({
        app_id: appB.id,
        storage_target_id: Number(targetId),
        triggered_by: 'manual',
        status: 'triggered',
      })

      // Act — App A's key tries to fetch credentials for App B's job
      const res = await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: jobB.id })
        .set('Authorization', `Bearer ${appKey}`)

      // Assert
      expect(res.status).toBe(403)

      // Verify job B was NOT transitioned
      const unchangedJob = db
        .prepare('SELECT status FROM backup_jobs WHERE id = ?')
        .get(jobB.id) as any
      expect(unchangedJob.status).toBe('triggered')
    })

    it('transitions referenced backup job status from triggered to in_progress and sets started_at', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid: targetId } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Local Job Target', 'local', 'active', now, now, '/var/backups')

      // Create backup job in triggered state
      const { createJob } = await import('../services/backup-jobs-service.js')
      const job = createJob({
        app_id: appId,
        storage_target_id: Number(targetId),
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      expect(res.status).toBe(200)
      expect(res.body.type).toBe('local')
      expect(res.body.local_path).toBe('/var/backups')

      // Verify job is now in_progress
      const updatedJob = db
        .prepare('SELECT status, started_at FROM backup_jobs WHERE id = ?')
        .get(job.id) as any
      expect(updatedJob.status).toBe('in_progress')
      expect(updatedJob.started_at).not.toBeNull()
    })

    it('returns 404 when job_id references a non-existent job', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid: targetId } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Local Target', 'local', 'active', now, now, '/var/backups')

      // Act — request with bogus job_id
      const res = await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: 'bk_bogus_nonexistent' })
        .set('Authorization', `Bearer ${appKey}`)

      // Assert — should 404, not silently succeed
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('Referenced backup job not found')
    })

    it('returns 400 when job_id references a job that is already rejected', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid: targetId } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Local Target Rejected Job', 'local', 'active', now, now, '/var/backups')

      const { createJob } = await import('../services/backup-jobs-service.js')
      const job = createJob({
        app_id: appId,
        storage_target_id: Number(targetId),
        triggered_by: 'manual',
        status: 'rejected',
      })

      // Act — request with job_id referencing a rejected job
      const res = await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      // Assert
      expect(res.status).toBe(400)
      expect(res.body.message).toContain('Cannot mark job in progress')
    })
  })
})
