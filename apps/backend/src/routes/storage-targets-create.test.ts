import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { S3Client } from '@aws-sdk/client-s3'
import { db } from '../db.js'
import { decrypt } from '../utils/encryption.js'
import { config } from '../config/index.js'
import {
  setupStorageTargetsTestAuth,
  resetStorageTargetsDb,
} from './storage-targets-test-helpers.js'

describe('Storage Targets - Create (POST) API', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    const auth = await setupStorageTargetsTestAuth()
    app = auth.app
    sessionCookie = auth.sessionCookie
  })

  beforeEach(() => {
    resetStorageTargetsDb()
  })

  describe('POST /api/storage-targets', () => {
    it('creates a local storage target successfully', async () => {
      const payload = {
        name: 'Local Target Test',
        type: 'local',
        description: 'Testing local target creation',
        status: 'active',
        local_path: '/tmp/test-local-target',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send(payload)

      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe(payload.name)
      expect(res.body.type).toBe(payload.type)
      expect(res.body.local_path).toBe(payload.local_path)
      expect(res.body.created_at).toBeDefined()
      expect(res.body.updated_at).toBeDefined()
      expect(res.body.deleted_at).toBeNull()

      expect(res.body.s3_access_key).toBeUndefined()
      expect(res.body.s3_secret_key).toBeUndefined()
      expect(res.body.sftp_private_key).toBeUndefined()
    })

    it('creates an S3 storage target with encrypted secrets', async () => {
      const payload = {
        name: 'S3 Target Test',
        type: 's3',
        description: 'Testing S3 target creation',
        status: 'active',
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_region: 'us-east-1',
        s3_bucket: 'my-test-bucket',
        s3_access_key: 'my-access-key-123',
        s3_secret_key: 'my-secret-key-456',
        s3_path: 'backups/prod/',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send(payload)

      expect(res.status).toBe(201)
      expect(res.body.id).toBeDefined()
      expect(res.body.name).toBe(payload.name)
      expect(res.body.type).toBe('s3')
      expect(res.body.s3_path).toBe('backups/prod')

      expect(res.body.s3_access_key).toBe('*************-123')
      expect(res.body.s3_secret_key).toBe('••••••••')

      const row = db
        .prepare('SELECT s3_access_key, s3_secret_key FROM storage_targets WHERE id = ?')
        .get(res.body.id) as { s3_access_key: string; s3_secret_key: string }
      expect(row.s3_access_key).not.toBe('my-access-key-123')
      expect(row.s3_secret_key).not.toBe('my-secret-key-456')
      expect(decrypt(row.s3_access_key, config.betterAuthSecret)).toBe('my-access-key-123')
      expect(decrypt(row.s3_secret_key, config.betterAuthSecret)).toBe('my-secret-key-456')
    })

    it('normalizes leading/trailing slashes in s3_path on create', async () => {
      const basePayload = {
        type: 's3',
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_region: 'us-east-1',
        s3_bucket: 'my-test-bucket',
        s3_access_key: 'my-access-key-123',
        s3_secret_key: 'my-secret-key-456',
      }

      const resWithSlashes = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ ...basePayload, name: 'S3 Leading Slash', s3_path: '/backups/prod/' })

      expect(resWithSlashes.status).toBe(201)
      expect(resWithSlashes.body.s3_path).toBe('backups/prod')

      const resSlashOnly = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ ...basePayload, name: 'S3 Slash Only', s3_path: '/' })

      expect(resSlashOnly.status).toBe(201)
      expect(resSlashOnly.body.s3_path).toBeNull()
    })

    it('rejects SFTP storage target creation with 400 when SFTP is disabled', async () => {
      const payload = {
        name: 'SFTP Target Test',
        type: 'sftp',
        description: 'Testing SFTP target creation',
        status: 'active',
        sftp_host: 'sftp.example.com',
        sftp_port: 22,
        sftp_username: 'backupuser',
        sftp_password: 'supersecretpassword',
        sftp_path: '/home/backupuser/backups',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send(payload)

      expect(res.status).toBe(400)
      expect(res.body.message).toMatch(/sftp/i)
    })

    it('GET /api/storage-targets/enabled-types returns enabled types', async () => {
      const res = await request(app)
        .get('/api/storage-targets/enabled-types')
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ enabledTypes: ['s3', 'local'] })
    })

    it('returns 400 when name is missing', async () => {
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          type: 'local',
          local_path: '/tmp/test',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.name).toBeDefined()
    })

    it('returns 400 when type is invalid', async () => {
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Invalid Type Target',
          type: 'gcs',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.type).toBeDefined()
    })

    it('returns 400 when name is duplicate (active target)', async () => {
      const now = new Date().toISOString()
      db.prepare(
        `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
      ).run('Existing Target', 'local', 'active', now, now, '/tmp/existing')

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Existing Target',
          type: 'local',
          local_path: '/tmp/new',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors.name).toContain('Storage target name must be unique')
    })

    it('returns 400 when S3 required fields are missing', async () => {
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Incomplete S3',
          type: 's3',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.s3_endpoint).toBeDefined()
      expect(res.body.fieldErrors.s3_bucket).toBeDefined()
    })

    it('returns 400 when SFTP required fields are missing', async () => {
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'Incomplete SFTP',
          type: 'sftp',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors).toBeDefined()
      expect(res.body.fieldErrors.sftp_host).toBeDefined()
      expect(res.body.fieldErrors.sftp_username).toBeDefined()
      expect(res.body.fieldErrors.sftp_private_key).toContain(
        'At least one of sftp_private_key or sftp_password is required',
      )
      expect(res.body.fieldErrors.sftp_path).toBeDefined()
    })

    it('creates an S3 storage target with optional s3_public_endpoint returned unmasked', async () => {
      const payload = {
        name: 'S3 Split Horizon',
        type: 's3',
        s3_endpoint: 'http://rustfs:9000',
        s3_public_endpoint: 'https://s3.public.example.com',
        s3_bucket: 'my-test-bucket',
        s3_access_key: 'my-access-key-123',
        s3_secret_key: 'my-secret-key-456',
      }

      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send(payload)

      expect(res.status).toBe(201)
      expect(res.body.s3_endpoint).toBe('http://rustfs:9000')
      expect(res.body.s3_public_endpoint).toBe('https://s3.public.example.com')
    })

    it('returns 400 when s3_public_endpoint is not a valid http/https URL', async () => {
      const res = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'S3 Invalid Public Endpoint',
          type: 's3',
          s3_endpoint: 'http://rustfs:9000',
          s3_public_endpoint: 'ftp://s3.public.example.com',
          s3_bucket: 'my-test-bucket',
          s3_access_key: 'my-access-key-123',
          s3_secret_key: 'my-secret-key-456',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors?.s3_public_endpoint).toBeDefined()
    })

    it('clears s3_public_endpoint to null via PUT with null or empty string', async () => {
      const created = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'S3 Clearable',
          type: 's3',
          s3_endpoint: 'http://rustfs:9000',
          s3_public_endpoint: 'https://s3.public.example.com',
          s3_bucket: 'my-test-bucket',
          s3_access_key: 'my-access-key-123',
          s3_secret_key: 'my-secret-key-456',
        })
      expect(created.status).toBe(201)

      const clearedWithEmpty = await request(app)
        .put(`/api/storage-targets/${created.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ s3_public_endpoint: '' })
      expect(clearedWithEmpty.status).toBe(200)
      expect(clearedWithEmpty.body.s3_public_endpoint).toBeNull()

      const restored = await request(app)
        .put(`/api/storage-targets/${created.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ s3_public_endpoint: 'https://s3.public.example.com' })
      expect(restored.status).toBe(200)
      expect(restored.body.s3_public_endpoint).toBe('https://s3.public.example.com')

      const clearedWithNull = await request(app)
        .put(`/api/storage-targets/${created.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ s3_public_endpoint: null })
      expect(clearedWithNull.status).toBe(200)
      expect(clearedWithNull.body.s3_public_endpoint).toBeNull()
    })

    it('keeps Connection Test on s3_endpoint when s3_public_endpoint is configured', async () => {
      const created = await request(app)
        .post('/api/storage-targets')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          name: 'S3 Connection Test Endpoint',
          type: 's3',
          s3_endpoint: 'http://rustfs:9000',
          s3_public_endpoint: 'https://s3.public.example.com',
          s3_bucket: 'my-test-bucket',
          s3_access_key: 'my-access-key-123',
          s3_secret_key: 'my-secret-key-456',
        })
      expect(created.status).toBe(201)

      let testedEndpointHost: string | undefined
      vi.spyOn(S3Client.prototype, 'send').mockImplementation(function (this: S3Client) {
        return Promise.resolve(this.config.endpoint?.()).then((ep) => {
          testedEndpointHost = ep?.hostname
          return {} as never
        })
      } as never)

      const testRes = await request(app)
        .post(`/api/storage-targets/${created.body.id}/test`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(testRes.status).toBe(200)
      expect(testRes.body.success).toBe(true)
      expect(testedEndpointHost).toBe('rustfs')
    })
  })
})
