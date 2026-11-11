import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import { createApp } from '../services/apps-service.js'
import { createAppKey } from '../services/app-keys-service.js'
import { createStorageTarget } from '../services/storage-targets-service.js'
import { createJob } from '../services/backup-jobs-service.js'

vi.mock(import('../services/trigger-sender.js'), () => ({
  sendTrigger: vi.fn(),
}))

vi.mock(import('../services/backup-verification-service.js'), () => ({
  verifyBackupFile: vi.fn(),
  getVerificationsForJob: vi.fn(),
}))

describe('Backup Jobs API Endpoints', () => {
  let app: Express
  let appKey: string
  let appId: number
  let targetId: number
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `trigger-test-${Date.now()}@mail.local`
    const { createUser } = await import('../services/auth-service.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Trigger Tester',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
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

    it('rejects self-report with inactive (but not deleted) storage target with 400', async () => {
      // Set target to inactive without soft-deleting
      db.prepare("UPDATE storage_targets SET status = 'inactive' WHERE id = ?").run(targetId)

      const res = await request(app)
        .post('/api/backup-jobs/report')
        .set('Authorization', `Bearer ${appKey}`)
        .send({
          storage_target_id: targetId,
          status: 'success',
          bytes_uploaded: 1024,
          duration_seconds: 10,
        })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('inactive')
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

  describe('POST /api/backup-jobs/trigger (Operator Trigger)', () => {
    beforeEach(async () => {
      const { sendTrigger } = await import('../services/trigger-sender.js')
      ;(sendTrigger as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: true,
        status: 200,
      })
    })

    it('returns 401 without session cookie', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .send({ app_id: appId, storage_target_id: targetId })

      expect(res.status).toBe(401)
    })

    it('creates a triggered job and returns 201 on successful webhook', async () => {
      const { sendTrigger } = await import('../services/trigger-sender.js')

      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId, storage_target_id: targetId })

      expect(res.status).toBe(201)
      expect(res.body.id).toMatch(/^bk_[a-f0-9]+$/)
      expect(res.body.app_id).toBe(appId)
      expect(res.body.storage_target_id).toBe(targetId)
      expect(res.body.triggered_by).toBe('manual')
      expect(res.body.status).toBe('triggered')
      expect(res.body.callback_url).toMatch(
        /^http:\/\/localhost:3000\/api\/backup-jobs\/bk_[a-f0-9]+\/result$/,
      )

      expect(sendTrigger).toHaveBeenCalledTimes(1)
      expect(sendTrigger).toHaveBeenCalledWith(
        'http://localhost:3000',
        expect.stringMatching(/^tr_[0-9a-f]{32}$/),
        res.body.id,
        res.body.callback_url,
        targetId,
      )

      // Verify DB row
      const row = db.prepare('SELECT * FROM backup_jobs WHERE id = ?').get(res.body.id) as any
      expect(row).toBeDefined()
      expect(row.status).toBe('triggered')
      expect(row.triggered_by).toBe('manual')
    })

    it('returns 409 when an active backup job exists for the app', async () => {
      createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId, storage_target_id: targetId })

      expect(res.status).toBe(409)
      expect(res.body.message).toContain('already in progress')
    })

    it('returns 400 when no storage target specified and app has no default', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('No storage target specified')
    })

    it('returns 400 when storage target does not exist', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId, storage_target_id: 999999 })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('Storage target not found or is inactive')
    })

    it('returns 400 when storage target is soft-deleted', async () => {
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        new Date().toISOString(),
        targetId,
      )

      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId, storage_target_id: targetId })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('Storage target not found or is inactive')
    })

    it('returns 400 when app has no trigger token configured', async () => {
      db.prepare(
        'UPDATE apps SET trigger_token_hash = NULL, trigger_token_encrypted = NULL WHERE id = ?',
      ).run(appId)

      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId, storage_target_id: targetId })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('App has no trigger token configured')
    })

    it('returns 502 and updates job to rejected when app returns non-200', async () => {
      const { sendTrigger } = await import('../services/trigger-sender.js')
      ;(sendTrigger as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        status: 500,
        error: 'App returned 500: Internal Server Error',
      })

      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId, storage_target_id: targetId })

      expect(res.status).toBe(502)
      expect(res.body.status).toBe('rejected')
      expect(res.body.error_message).toBe('App returned 500: Internal Server Error')
    })

    it('returns 502 and updates job to rejected when app is unreachable', async () => {
      const { sendTrigger } = await import('../services/trigger-sender.js')
      ;(sendTrigger as ReturnType<typeof vi.fn>).mockResolvedValue({
        success: false,
        status: undefined,
        error: 'App unreachable: getaddrinfo ENOTFOUND localhost',
      })

      const res = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .send({ app_id: appId, storage_target_id: targetId })

      expect(res.status).toBe(502)
      expect(res.body.status).toBe('rejected')
      expect(res.body.error_message).toBe('App unreachable: getaddrinfo ENOTFOUND localhost')
    })
  })

  describe('POST /api/backup-jobs/:id/cancel', () => {
    it('returns 401 without session cookie', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app).post(`/api/backup-jobs/${job.id}/cancel?app_id=${appId}`)
      expect(res.status).toBe(401)
    })

    it('returns 400 when app_id query parameter is missing', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/cancel`)
        .set('Cookie', sessionCookie)
      expect(res.status).toBe(400)
      expect(res.body.message).toContain('app_id')
    })

    it('cancels a triggered job to rejected', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/cancel?app_id=${appId}`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.status).toBe('rejected')
      expect(res.body.error_message).toBe('Cancelled by user')
    })

    it('cancels an in_progress job to failed', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/cancel?app_id=${appId}`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.status).toBe('failed')
      expect(res.body.error_message).toBe('Cancelled by user')
    })

    it('returns 404 for non-existent job', async () => {
      const res = await request(app)
        .post('/api/backup-jobs/bk_nonexistent/cancel?app_id=1')
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(404)
    })

    it('returns 400 for terminal job', async () => {
      const job = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'success',
      })

      const res = await request(app)
        .post(`/api/backup-jobs/${job.id}/cancel?app_id=${appId}`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(400)
      expect(res.body.message).toBe('Only active jobs can be cancelled')
    })
  })

  describe('GET /api/backup-jobs', () => {
    it('returns 401 without session cookie', async () => {
      const res = await request(app).get('/api/backup-jobs').query({ app_id: appId })
      expect(res.status).toBe(401)
    })

    it('returns 400 when app_id query parameter is missing', async () => {
      const res = await request(app).get('/api/backup-jobs').set('Cookie', sessionCookie)
      expect(res.status).toBe(400)
      expect(res.body.message).toContain('app_id')
    })

    it('returns 400 when app_id query parameter is not an integer', async () => {
      const res = await request(app)
        .get('/api/backup-jobs')
        .set('Cookie', sessionCookie)
        .query({ app_id: 'abc' })
      expect(res.status).toBe(400)
      expect(res.body.message).toContain('app_id')
    })

    it('returns 404 when app does not exist or is soft-deleted', async () => {
      // Non-existent
      let res = await request(app)
        .get('/api/backup-jobs')
        .set('Cookie', sessionCookie)
        .query({ app_id: 999999 })
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('App not found')

      // Soft-deleted app
      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), appId)

      res = await request(app)
        .get('/api/backup-jobs')
        .set('Cookie', sessionCookie)
        .query({ app_id: appId })
      expect(res.status).toBe(404)
      expect(res.body.message).toBe('App not found')
    })

    it('returns empty array when App has no backup jobs', async () => {
      const res = await request(app)
        .get('/api/backup-jobs')
        .set('Cookie', sessionCookie)
        .query({ app_id: appId })
      expect(res.status).toBe(200)
      expect(res.body).toEqual([])
    })

    it('returns jobs sorted by triggered_at desc with storage_target_name', async () => {
      // Create some jobs
      const job1 = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'manual',
        status: 'success',
        triggered_at: '2026-06-21T10:00:00.000Z',
      })

      const job2 = createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'self',
        status: 'failed',
        error_message: 'Disk write error',
        triggered_at: '2026-06-21T11:00:00.000Z',
      })

      const res = await request(app)
        .get('/api/backup-jobs')
        .set('Cookie', sessionCookie)
        .query({ app_id: appId })

      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(2)
      expect(res.body[0].id).toBe(job2.id)
      expect(res.body[0].storage_target_name).toBe('Route Test Target')
      expect(res.body[1].id).toBe(job1.id)
      expect(res.body[1].storage_target_name).toBe('Route Test Target')
    })

    it('handles jobs where Storage Target has been soft-deleted (still returns target name)', async () => {
      createJob({
        app_id: appId,
        storage_target_id: targetId,
        triggered_by: 'self',
        status: 'success',
      })

      // Soft-delete target
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        new Date().toISOString(),
        targetId,
      )

      const res = await request(app)
        .get('/api/backup-jobs')
        .set('Cookie', sessionCookie)
        .query({ app_id: appId })

      expect(res.status).toBe(200)
      expect(res.body).toHaveLength(1)
      expect(res.body[0].storage_target_name).toBe('Route Test Target')
    })
  })

  describe('Verification Endpoints', () => {
    it('returns 401 for POST /api/backup-jobs/:id/verify without session', async () => {
      const res = await request(app).post('/api/backup-jobs/bk_123/verify')
      expect(res.status).toBe(401)
    })

    it('returns 401 for GET /api/backup-jobs/:id/verifications without session', async () => {
      const res = await request(app).get('/api/backup-jobs/bk_123/verifications')
      expect(res.status).toBe(401)
    })

    it('POST /api/backup-jobs/:id/verify triggers verification and returns 201', async () => {
      const { verifyBackupFile } = await import('../services/backup-verification-service.js')
      const mockVerification = {
        id: 1,
        backup_job_id: 'bk_123',
        status: 'success' as const,
        verified_at: '2026-06-24T12:00:00Z',
        error_message: null,
        file_size_on_target: 1000,
        verified_by: 'user' as const,
      }
      vi.mocked(verifyBackupFile).mockResolvedValueOnce(mockVerification)

      const res = await request(app)
        .post('/api/backup-jobs/bk_123/verify')
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(201)
      expect(res.body).toEqual(mockVerification)
      expect(verifyBackupFile).toHaveBeenCalledWith('bk_123', 'user')
    })

    it('GET /api/backup-jobs/:id/verifications returns history and 200', async () => {
      const { getVerificationsForJob } = await import('../services/backup-verification-service.js')
      const mockHistory = [
        {
          id: 1,
          backup_job_id: 'bk_123',
          status: 'success' as const,
          verified_at: '2026-06-24T12:00:00Z',
          error_message: null,
          file_size_on_target: 1000,
          verified_by: 'user' as const,
        },
      ]
      vi.mocked(getVerificationsForJob).mockReturnValueOnce(mockHistory)

      const res = await request(app)
        .get('/api/backup-jobs/bk_123/verifications')
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body).toEqual(mockHistory)
      expect(getVerificationsForJob).toHaveBeenCalledWith('bk_123')
    })
  })
})
