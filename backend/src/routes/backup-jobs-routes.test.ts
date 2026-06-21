import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import { createApp } from '../services/apps-service.js'
import { createAppKey } from '../services/app-keys-service.js'
import { createStorageTarget } from '../services/storage-targets-service.js'
import { createJob } from '../services/backup-jobs-service.js'

describe('Backup Jobs API Endpoints', () => {
  let app: Express
  let appKey: string
  let appId: number
  let targetId: number

  beforeAll(async () => {
    app = await buildApp('full')
  })

  beforeEach(() => {
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM app_keys').run()
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()

    // Create an active App
    const appRecord = createApp({
      name: 'Backup Route Test App',
      url: 'http://localhost:3000',
      status: 'active',
    })
    appId = appRecord.id

    // Create App Key
    const key = createAppKey(appId, 'Route Test Key')
    appKey = key.key

    // Create active Storage Target
    const target = createStorageTarget({
      name: 'Route Test Target',
      type: 'local',
      local_path: '/tmp/test-backup-route',
    })
    targetId = target.id
  })

  describe('Auth Guard', () => {
    it('returns 401 for POST /api/backup-jobs/report without App Key', async () => {
      const res = await request(app).post('/api/backup-jobs/report').send({
        storage_target_id: targetId,
        status: 'success',
      })
      expect(res.status).toBe(401)
    })

    it('returns 401 for POST /api/backup-jobs/:id/result without App Key', async () => {
      const res = await request(app).post('/api/backup-jobs/bk_123/result').send({
        status: 'success',
      })
      expect(res.status).toBe(401)
    })
  })

  describe('POST /api/backup-jobs/report (Self-Report)', () => {
    it('creates a self-reported backup job with success status', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/report')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          storage_target_id: targetId,
          status: 'success',
          bytes_uploaded: 500,
          duration_seconds: 10,
        })

      expect(res.status).toBe(201)
      expect(res.body.id).toMatch(/^bk_[a-f0-9]+$/)
      expect(res.body.app_id).toBe(appId)
      expect(res.body.storage_target_id).toBe(targetId)
      expect(res.body.triggered_by).toBe('self')
      expect(res.body.status).toBe('success')
      expect(res.body.bytes_uploaded).toBe(500)
      expect(res.body.duration_seconds).toBe(10)
      expect(res.body.triggered_at).toBeDefined()
      expect(res.body.started_at).toBeDefined()

      // Verify db row
      const row = db.prepare('SELECT * FROM backup_jobs WHERE id = ?').get(res.body.id) as any
      expect(row).toBeDefined()
      expect(row.status).toBe('success')
      expect(row.triggered_by).toBe('self')
    })

    it('creates a self-reported backup job with failed status and error_message', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/report')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          storage_target_id: targetId,
          status: 'failed',
          error_message: 'Drive disconnected',
        })

      expect(res.status).toBe(201)
      expect(res.body.status).toBe('failed')
      expect(res.body.error_message).toBe('Drive disconnected')
    })

    it('rejects self-report with failed status but missing error_message with 400', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/report')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          storage_target_id: targetId,
          status: 'failed',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors.error_message).toBeDefined()
    })

    it('rejects self-report with unknown storage target with 400', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/report')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          storage_target_id: 999999,
          status: 'success',
        })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('Storage target not found')
    })

    it('rejects self-report with soft-deleted storage target with 400', async () => {
      // Soft delete target
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        new Date().toISOString(),
        targetId,
      )

      const res = await request(app)
        .post('/api/backup-jobs/report')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          storage_target_id: targetId,
          status: 'success',
        })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('Storage target not found')
    })

    it('bypasses concurrency guard for self-reported backups', async () => {
      // Create a triggered backup job to represent an active backup
      createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      // Self report should still succeed
      const res = await request(app)
        .post('/api/backup-jobs/report')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          storage_target_id: targetId,
          status: 'success',
        })

      expect(res.status).toBe(201)
      expect(res.body.status).toBe('success')
    })
  })

  describe('POST /api/backup-jobs/:id/result (Result Callback)', () => {
    it('transitions job from in_progress to success and records metrics', async () => {
      // Create job in triggered, then transition to in_progress
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      // Fetch credentials to simulate transition to in_progress
      await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          status: 'success',
          bytes_uploaded: 2048,
          duration_seconds: 5,
        })

      expect(res.status).toBe(200)
      expect(res.body.status).toBe('success')
      expect(res.body.bytes_uploaded).toBe(2048)
      expect(res.body.duration_seconds).toBe(5)
      expect(res.body.completed_at).not.toBeNull()

      // Verify DB
      const row = db
        .prepare('SELECT status, bytes_uploaded FROM backup_jobs WHERE id = ?')
        .get(job.id) as any
      expect(row.status).toBe('success')
      expect(row.bytes_uploaded).toBe(2048)
    })

    it('transitions job from in_progress to failed and records error_message', async () => {
      // Create job in triggered, then transition to in_progress
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          status: 'failed',
          error_message: 'Upload failed: timeout',
        })

      expect(res.status).toBe(200)
      expect(res.body.status).toBe('failed')
      expect(res.body.error_message).toBe('Upload failed: timeout')
    })

    it('rejects transition if status is failed but error_message is missing', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      await request(app)
        .get(`/api/storage-targets/${targetId}/credentials`)
        .query({ job_id: job.id })
        .set('Authorization', `Bearer ${appKey}`)

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          status: 'failed',
        })

      expect(res.status).toBe(400)
      expect(res.body.fieldErrors.error_message).toBeDefined()
    })

    it('rejects invalid status transitions (e.g. triggered -> success) with 400', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/result`)
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          status: 'success',
        })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('Invalid status transition')
    })

    it('returns 404 for nonexistent job id', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/bk_nonexistent/result')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          status: 'success',
        })

      expect(res.status).toBe(404)
    })
  })
})
