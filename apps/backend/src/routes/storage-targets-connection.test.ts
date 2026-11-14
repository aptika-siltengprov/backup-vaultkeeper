import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../db.js'
import { createApp, createAppKey, createJob } from '../modules/backup/index.js'
import {
  setupStorageTargetsTestAuth,
  resetStorageTargetsDb,
} from './storage-targets-test-helpers.js'

describe('Storage Targets - Test & Credentials API', () => {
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

  describe('POST /api/storage-targets/:id/test', () => {
    it('returns 200 with success for local target pointing to a writable path', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Test Target', 'local', 'active', now, now, '/tmp')

      const res = await request(app)
        .post(`/api/storage-targets/${lastInsertRowid}/test`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body).toEqual({
        success: true,
        message: "Connected to local path '/tmp'",
      })
    })

    it('returns 200 with success: false for local target pointing to a non-existent path', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run('Test Target Bad Path', 'local', 'active', now, now, '/nonexistent-path-for-testing')

      const res = await request(app)
        .post(`/api/storage-targets/${lastInsertRowid}/test`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body).toEqual({
        success: false,
        error: "Local: path '/nonexistent-path-for-testing' does not exist",
      })
    })

    it('returns 404 for non-existent target', async () => {
      const res = await request(app)
        .post('/api/storage-targets/9999/test')
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 404 for soft-deleted target', async () => {
      const now = new Date().toISOString()
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at, local_path)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run('Deleted Target', 'local', 'inactive', now, now, now, '/tmp/deleted')

      const res = await request(app)
        .post(`/api/storage-targets/${lastInsertRowid}/test`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })
  })

  describe('GET /api/storage-targets/:id/credentials', () => {
    let appKey: string
    let appId: number

    beforeEach(() => {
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

      const job = createJob({
        app_id: appId,
        storage_target_id: Number(targetAId),
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app)
        .get(`/api/storage-targets/${targetBId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      expect(res.status).toBe(400)
    })

    it('returns 403 when job_id references a job belonging to a different app', async () => {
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

      const jobB = createJob({
        app_id: appB.id,
        storage_target_id: Number(targetId),
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: jobB.id })
        .set('Authorization', `Bearer ${appKey}`)

      expect(res.status).toBe(403)

      const unchangedJob = db
        .prepare('SELECT status FROM backup_jobs WHERE id = ?')
        .get(jobB.id) as { status: string }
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

      const updatedJob = db
        .prepare('SELECT status, started_at FROM backup_jobs WHERE id = ?')
        .get(job.id) as { status: string; started_at: string | null }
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

      const res = await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: 'bk_bogus_nonexistent' })
        .set('Authorization', `Bearer ${appKey}`)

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

      const job = createJob({
        app_id: appId,
        storage_target_id: Number(targetId),
        triggered_by: 'manual',
        status: 'rejected',
      })

      const res = await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('Cannot mark job in progress')
    })
  })
})
