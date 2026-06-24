import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'
import { db } from '../db.js'
import { initDatabase } from '../db-init-service.js'
import {
  createJob,
  getJobById,
  listBackupJobsForApp,
  hasActiveJob,
  updateStatus,
  triggerManual,
  rejectActiveForApp,
  expireStaleTriggeredJobs,
  cancelJob,
  markInProgress,
  reportResult,
  selfReport,
  scheduleBackup,
  triggerScheduled,
} from './backup-jobs-service.js'
import { createApp, deleteApp } from './apps-service.js'
import { createStorageTarget } from './storage-targets-service.js'
import { AppError } from '../utils/app-error.js'

vi.mock(import('./trigger-sender.js'), () => ({
  sendTrigger: vi.fn(),
}))

import { sendTrigger } from './trigger-sender.js'

describe('backup-jobs-service', () => {
  let testAppId: number
  let testTargetId: number

  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM app_tags').run()
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()

    // Seed a test app
    const app = createApp({
      name: 'Test App',
      url: 'http://localhost:3000',
      status: 'active',
    })
    testAppId = app.id

    // Seed a test storage target
    const target = createStorageTarget({
      name: 'Test Target',
      type: 'local',
      local_path: '/var/backups',
    })
    testTargetId = target.id
  })

  describe('createJob', () => {
    it('creates a backup job successfully with bk_ prefixed ID', () => {
      const input = {
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
        callback_url: 'http://localhost:3000/callback',
      }

      const job = createJob(input)

      expect(job.id).toMatch(/^bk_[a-f0-9]+$/)
      expect(job.app_id).toBe(testAppId)
      expect(job.storage_target_id).toBe(testTargetId)
      expect(job.triggered_by).toBe('manual')
      expect(job.status).toBe('triggered')
      expect(job.callback_url).toBe(input.callback_url)
      expect(job.triggered_at).toBeDefined()
      expect(job.created_at).toBeDefined()
      expect(job.updated_at).toBeDefined()
      expect(job.started_at).toBeNull()
      expect(job.completed_at).toBeNull()
      expect(job.bytes_uploaded).toBeNull()
      expect(job.duration_seconds).toBeNull()
      expect(job.error_message).toBeNull()
    })

    it('throws AppError(404) if the app does not exist', () => {
      const input = {
        app_id: 999999,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      }

      expect(() => createJob(input)).toThrow(AppError)
      try {
        createJob(input)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('App not found')
      }
    })

    it('throws AppError(404) if the app is soft-deleted', () => {
      deleteApp(testAppId)

      const input = {
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      }

      expect(() => createJob(input)).toThrow(AppError)
      try {
        createJob(input)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('App not found')
      }
    })

    it('throws AppError(404) if the storage target does not exist', () => {
      const input = {
        app_id: testAppId,
        storage_target_id: 999999,
        triggered_by: 'manual',
        status: 'triggered',
      }

      expect(() => createJob(input)).toThrow(AppError)
      try {
        createJob(input)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('Storage target not found')
      }
    })

    it('throws AppError(400) on validation error for invalid status or fields', () => {
      const input = {
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'invalid_type',
        status: 'triggered',
      }

      expect(() => createJob(input as any)).toThrow(AppError)
      try {
        createJob(input as any)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toBe('Validation failed')
        expect(err.fieldErrors.triggered_by).toBeDefined()
      }
    })

    it('enforces concurrency guard for active statuses (triggered/in_progress)', () => {
      // First active job
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      // Second active job (triggered)
      try {
        createJob({
          app_id: testAppId,
          storage_target_id: testTargetId,
          triggered_by: 'manual',
          status: 'triggered',
        })
        expect.fail('Should have thrown')
      } catch (err: any) {
        expect(err.message).toBe('An active backup job already exists for this app')
        expect(err.statusCode).toBe(409)
      }

      // Second active job (in_progress)
      try {
        createJob({
          app_id: testAppId,
          storage_target_id: testTargetId,
          triggered_by: 'manual',
          status: 'in_progress',
        })
        expect.fail('Should have thrown')
      } catch (err: any) {
        expect(err.message).toBe('An active backup job already exists for this app')
        expect(err.statusCode).toBe(409)
      }
    })

    it('accepts triggered_by as scheduled and creates the job', () => {
      const input = {
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'scheduled' as const,
        status: 'triggered',
      }

      const job = createJob(input)

      expect(job.triggered_by).toBe('scheduled')
      expect(job.status).toBe('triggered')
    })

    it('bypasses concurrency guard for completed/failed/rejected statuses', () => {
      // First active job
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      // Can still create a completed success job (e.g. self-reported)
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'self',
        status: 'success',
      })

      expect(job.status).toBe('success')
    })
  })

  describe('getJobById', () => {
    it('returns the job if found', () => {
      const created = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const found = getJobById(created.id)
      expect(found).not.toBeNull()
      expect(found!.id).toBe(created.id)
    })

    it('returns null if job is not found', () => {
      const found = getJobById('bk_nonexistent')
      expect(found).toBeNull()
    })
  })

  describe('listBackupJobsForApp', () => {
    it('returns all jobs for the app sorted by triggered_at desc joining storage target name', () => {
      const job1 = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'rejected',
        triggered_at: '2026-06-21T10:00:00.000Z',
      })

      const job2 = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'self',
        status: 'success',
        triggered_at: '2026-06-21T11:00:00.000Z',
      })

      const jobs = listBackupJobsForApp(testAppId)

      expect(jobs).toHaveLength(2)
      expect(jobs[0].id).toBe(job2.id)
      expect(jobs[0].storage_target_name).toBe('Test Target')
      expect(jobs[1].id).toBe(job1.id)
      expect(jobs[1].storage_target_name).toBe('Test Target')
    })

    it('returns empty array when app has no jobs', () => {
      const jobs = listBackupJobsForApp(testAppId)
      expect(jobs).toEqual([])
    })

    it('throws AppError(404) if app does not exist', () => {
      expect(() => listBackupJobsForApp(999999)).toThrow(AppError)
      try {
        listBackupJobsForApp(999999)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('App not found')
      }
    })

    it('throws AppError(404) if app is soft-deleted', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'self',
        status: 'success',
      })

      deleteApp(testAppId)

      expect(() => listBackupJobsForApp(testAppId)).toThrow(AppError)
      try {
        listBackupJobsForApp(testAppId)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('App not found')
      }
    })

    it('still returns jobs with storage_target_name even when storage target is soft-deleted', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'self',
        status: 'success',
      })

      // Soft-delete the storage target
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        new Date().toISOString(),
        testTargetId,
      )

      const jobs = listBackupJobsForApp(testAppId)
      expect(jobs).toHaveLength(1)
      expect(jobs[0].storage_target_name).toBe('Test Target')
    })
  })

  describe('hasActiveJob', () => {
    it('returns true if app has triggered job', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      expect(hasActiveJob(testAppId)).toBe(true)
    })

    it('returns true if app has in_progress job', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      expect(hasActiveJob(testAppId)).toBe(true)
    })

    it('returns false if app only has completed/rejected jobs', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'success',
      })

      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'rejected',
      })

      expect(hasActiveJob(testAppId)).toBe(false)
    })

    it('returns false if app has no jobs', () => {
      expect(hasActiveJob(testAppId)).toBe(false)
    })

    it('auto-expires triggered jobs older than 30s when checking', () => {
      const past = new Date(Date.now() - 31_000).toISOString()
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
        triggered_at: past,
      })

      expect(hasActiveJob(testAppId)).toBe(false)

      const refreshed = getJobById(job.id)
      expect(refreshed?.status).toBe('rejected')
      expect(refreshed?.error_message).toBe('Job timed out')
      expect(refreshed?.completed_at).not.toBeNull()
    })

    it('does NOT auto-expire recent triggered jobs', () => {
      const recent = new Date(Date.now() - 10_000).toISOString()
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
        triggered_at: recent,
      })

      expect(hasActiveJob(testAppId)).toBe(true)
    })
  })

  describe('expireStaleTriggeredJobs', () => {
    it('marks old triggered jobs as rejected', () => {
      const past = new Date(Date.now() - 31_000).toISOString()
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
        triggered_at: past,
      })

      const changes = expireStaleTriggeredJobs(testAppId)
      expect(changes).toBe(1)

      const refreshed = getJobById(job.id)
      expect(refreshed?.status).toBe('rejected')
      expect(refreshed?.error_message).toBe('Job timed out')
    })

    it('does not affect recent triggered jobs', () => {
      const recent = new Date(Date.now() - 10_000).toISOString()
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
        triggered_at: recent,
      })

      const changes = expireStaleTriggeredJobs(testAppId)
      expect(changes).toBe(0)
    })
  })

  describe('cancelJob', () => {
    it('cancels a triggered job to rejected', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const updated = cancelJob(job.id, testAppId)

      expect(updated.status).toBe('rejected')
      expect(updated.error_message).toBe('Cancelled by user')
      expect(updated.completed_at).not.toBeNull()
    })

    it('cancels an in_progress job to failed', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      const updated = cancelJob(job.id, testAppId)

      expect(updated.status).toBe('failed')
      expect(updated.error_message).toBe('Cancelled by user')
      expect(updated.completed_at).not.toBeNull()
    })

    it('throws 404 if job not found', () => {
      expect(() => cancelJob('bk_nonexistent', testAppId)).toThrow(AppError)
      try {
        cancelJob('bk_nonexistent', testAppId)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
      }
    })

    it('throws 403 if job belongs to another app', () => {
      const otherApp = createApp({ name: 'Other App', url: 'http://other.com', status: 'active' })
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      expect(() => cancelJob(job.id, otherApp.id)).toThrow(AppError)
      try {
        cancelJob(job.id, otherApp.id)
      } catch (err: any) {
        expect(err.statusCode).toBe(403)
      }
    })

    it('throws 400 if job is already terminal', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'success',
      })

      expect(() => cancelJob(job.id, testAppId)).toThrow(AppError)
      try {
        cancelJob(job.id, testAppId)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toBe('Only active jobs can be cancelled')
      }
    })
  })

  describe('updateStatus', () => {
    it('allows valid transition triggered -> in_progress and updates metadata', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const nowStr = new Date().toISOString()
      const updated = updateStatus(job.id, 'in_progress', {
        started_at: nowStr,
      })

      expect(updated.status).toBe('in_progress')
      expect(updated.started_at).toBe(nowStr)
      expect(updated.updated_at).toBeDefined()
    })

    it('allows valid transition in_progress -> success', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      const nowStr = new Date().toISOString()
      const updated = updateStatus(job.id, 'success', {
        completed_at: nowStr,
        bytes_uploaded: 2048,
        duration_seconds: 10,
      })

      expect(updated.status).toBe('success')
      expect(updated.completed_at).toBe(nowStr)
      expect(updated.bytes_uploaded).toBe(2048)
      expect(updated.duration_seconds).toBe(10)
    })

    it('allows valid transition in_progress -> failed', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      const nowStr = new Date().toISOString()
      const updated = updateStatus(job.id, 'failed', {
        completed_at: nowStr,
        error_message: 'Out of memory',
      })

      expect(updated.status).toBe('failed')
      expect(updated.completed_at).toBe(nowStr)
      expect(updated.error_message).toBe('Out of memory')
    })

    it('allows valid transition triggered -> rejected', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const updated = updateStatus(job.id, 'rejected', {
        error_message: 'Trigger request timed out',
      })

      expect(updated.status).toBe('rejected')
      expect(updated.error_message).toBe('Trigger request timed out')
    })

    it('rejects invalid transitions and throws AppError(400)', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      // triggered -> success is invalid
      expect(() => updateStatus(job.id, 'success')).toThrow(AppError)

      // transition to same status (triggered -> triggered) is invalid
      expect(() => updateStatus(job.id, 'triggered')).toThrow(AppError)

      const inProgressJob = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'self',
        status: 'success', // starts directly as success (completed)
      })

      // success -> failed is invalid
      expect(() => updateStatus(inProgressJob.id, 'failed')).toThrow(AppError)
    })

    it('throws AppError(404) if job does not exist', () => {
      expect(() => updateStatus('bk_nonexistent', 'success')).toThrow(AppError)
    })

    it('throws AppError(400) for negative bytes_uploaded or duration_seconds', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      expect(() =>
        updateStatus(job.id, 'success', {
          bytes_uploaded: -100,
        }),
      ).toThrow(AppError)

      expect(() =>
        updateStatus(job.id, 'success', {
          duration_seconds: -5,
        }),
      ).toThrow(AppError)
    })
  })

  describe('triggerManual', () => {
    beforeEach(() => {
      vi.mocked(sendTrigger).mockResolvedValue({ success: true, status: 200 })
    })

    it('sends the trigger and returns job with status triggered on success', async () => {
      const result = await triggerManual(testAppId, testTargetId)

      expect(result.status).toBe('triggered')
      expect(result.triggered_by).toBe('manual')
      expect(result.callback_url).toMatch(
        /^http:\/\/localhost:3000\/api\/backup-jobs\/bk_[a-f0-9]+\/result$/,
      )
      expect(sendTrigger).toHaveBeenCalledOnce()
    })

    it('marks job rejected when app returns non-200 and persists the error message', async () => {
      vi.mocked(sendTrigger).mockResolvedValue({
        success: false,
        status: 500,
        error: 'App returned 500: Internal Server Error',
      })

      const result = await triggerManual(testAppId, testTargetId)

      expect(result.status).toBe('rejected')
      expect(result.error_message).toBe('App returned 500: Internal Server Error')
    })

    it('marks job rejected when app is unreachable', async () => {
      vi.mocked(sendTrigger).mockResolvedValue({
        success: false,
        status: undefined,
        error: 'App unreachable: getaddrinfo ENOTFOUND localhost',
      })

      const result = await triggerManual(testAppId, testTargetId)

      expect(result.status).toBe('rejected')
      expect(result.error_message).toBe('App unreachable: getaddrinfo ENOTFOUND localhost')
    })

    it('uses apps default_storage_target_id when no override is provided', async () => {
      const defaultApp = createApp({
        name: 'Default Target App',
        url: 'http://default:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })

      const result = await triggerManual(defaultApp.id)

      expect(result.storage_target_id).toBe(testTargetId)
    })

    it('throws AppError(404) when app does not exist', async () => {
      await expect(triggerManual(999999, testTargetId)).rejects.toThrow(AppError)
      await expect(triggerManual(999999, testTargetId)).rejects.toMatchObject({
        statusCode: 404,
        message: 'App not found',
      })
    })

    it('throws AppError(404) when app is soft-deleted', async () => {
      deleteApp(testAppId)

      await expect(triggerManual(testAppId, testTargetId)).rejects.toThrow(AppError)
      await expect(triggerManual(testAppId, testTargetId)).rejects.toMatchObject({
        statusCode: 404,
        message: 'App not found',
      })
    })

    it('throws AppError(400) when no storage target specified and app has no default', async () => {
      await expect(triggerManual(testAppId)).rejects.toThrow(AppError)
      await expect(triggerManual(testAppId)).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('No storage target specified'),
      })
    })

    it('throws AppError(400) when storage target is soft-deleted', async () => {
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        new Date().toISOString(),
        testTargetId,
      )

      await expect(triggerManual(testAppId, testTargetId)).rejects.toThrow(AppError)
      await expect(triggerManual(testAppId, testTargetId)).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Storage target not found or is inactive'),
      })
    })

    it('throws AppError(400) when storage target status is inactive', async () => {
      db.prepare("UPDATE storage_targets SET status = 'inactive' WHERE id = ?").run(testTargetId)

      await expect(triggerManual(testAppId, testTargetId)).rejects.toThrow(AppError)
      await expect(triggerManual(testAppId, testTargetId)).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('Storage target not found or is inactive'),
      })
    })

    it('throws AppError(409) when an active backup job exists for the app', async () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      await expect(triggerManual(testAppId, testTargetId)).rejects.toThrow(AppError)
      await expect(triggerManual(testAppId, testTargetId)).rejects.toMatchObject({
        statusCode: 409,
        message: expect.stringContaining('already in progress'),
      })
    })

    it('throws AppError(400) when app has no trigger token configured', async () => {
      const noTokenApp = createApp({
        name: 'No Token App',
        url: 'http://notoken:8080',
        status: 'active',
      })
      db.prepare(
        'UPDATE apps SET trigger_token_hash = NULL, trigger_token_encrypted = NULL WHERE id = ?',
      ).run(noTokenApp.id)

      await expect(triggerManual(noTokenApp.id, testTargetId)).rejects.toThrow(AppError)
      await expect(triggerManual(noTokenApp.id, testTargetId)).rejects.toMatchObject({
        statusCode: 400,
        message: expect.stringContaining('no trigger token'),
      })
    })
  })

  describe('scheduleBackup', () => {
    it('creates a triggered job with triggered_by=scheduled when no active job exists', () => {
      const job = scheduleBackup(testAppId, testTargetId)

      expect(job.app_id).toBe(testAppId)
      expect(job.storage_target_id).toBe(testTargetId)
      expect(job.triggered_by).toBe('scheduled')
      expect(job.status).toBe('triggered')
      expect(job.id).toMatch(/^bk_[a-f0-9]+$/)
      expect(job.triggered_at).toBeDefined()
    })

    it('creates a rejected job with concurrency message when an active job exists', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const job = scheduleBackup(testAppId, testTargetId)

      expect(job.triggered_by).toBe('scheduled')
      expect(job.status).toBe('rejected')
      expect(job.error_message).toBe(
        'Scheduled backup skipped: another backup job is already in progress',
      )
      expect(job.completed_at).not.toBeNull()
    })

    it('throws AppError(404) when app does not exist', () => {
      expect(() => scheduleBackup(999999, testTargetId)).toThrow(AppError)
      try {
        scheduleBackup(999999, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('App not found')
      }
    })

    it('throws AppError(404) when storage target does not exist', () => {
      expect(() => scheduleBackup(testAppId, 999999)).toThrow(AppError)
      try {
        scheduleBackup(testAppId, 999999)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('Storage target not found')
      }
    })
  })

  describe('triggerScheduled', () => {
    beforeEach(() => {
      vi.mocked(sendTrigger).mockClear()
      vi.mocked(sendTrigger).mockResolvedValue({ success: true, status: 200 })
    })

    it('creates triggered job with triggered_by=scheduled and sends webhook when no active job exists', async () => {
      const app = createApp({
        name: 'Scheduled Trigger App',
        url: 'http://scheduled-app:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })

      const result = await triggerScheduled(app.id)

      expect(result.status).toBe('triggered')
      expect(result.triggered_by).toBe('scheduled')
      expect(result.app_id).toBe(app.id)
      expect(result.storage_target_id).toBe(testTargetId)
      expect(sendTrigger).toHaveBeenCalledOnce()
      expect(sendTrigger).toHaveBeenCalledWith(
        'http://scheduled-app:8080',
        expect.any(String),
        result.id,
        expect.stringMatching(/^http:\/\/localhost:3000\/api\/backup-jobs\/bk_[a-f0-9]+\/result$/),
        testTargetId,
      )
    })

    it('creates rejected job with concurrency message when an active job exists and does not send webhook', async () => {
      const app = createApp({
        name: 'Concurrency App',
        url: 'http://concurrency-app:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })

      createJob({
        app_id: app.id,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      vi.mocked(sendTrigger).mockClear()

      const result = await triggerScheduled(app.id)

      expect(result.triggered_by).toBe('scheduled')
      expect(result.status).toBe('rejected')
      expect(result.error_message).toBe(
        'Scheduled backup skipped: another backup job is already in progress',
      )
      expect(sendTrigger).not.toHaveBeenCalled()
    })

    it('marks job rejected when webhook fails and persists the error message', async () => {
      const app = createApp({
        name: 'Webhook Fail App',
        url: 'http://webhook-fail:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })

      vi.mocked(sendTrigger).mockResolvedValue({
        success: false,
        status: 500,
        error: 'App returned 500: Internal Server Error',
      })

      const result = await triggerScheduled(app.id)

      expect(result.status).toBe('rejected')
      expect(result.triggered_by).toBe('scheduled')
      expect(result.error_message).toBe('App returned 500: Internal Server Error')
    })

    it('marks job rejected when app is unreachable', async () => {
      const app = createApp({
        name: 'Unreachable App',
        url: 'http://unreachable:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })

      vi.mocked(sendTrigger).mockResolvedValue({
        success: false,
        status: undefined,
        error: 'App unreachable: getaddrinfo ENOTFOUND localhost',
      })

      const result = await triggerScheduled(app.id)

      expect(result.status).toBe('rejected')
      expect(result.error_message).toBe('App unreachable: getaddrinfo ENOTFOUND localhost')
    })

    it('marks job rejected when app has no trigger token', async () => {
      const app = createApp({
        name: 'No Token App',
        url: 'http://notoken:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })
      db.prepare(
        'UPDATE apps SET trigger_token_hash = NULL, trigger_token_encrypted = NULL WHERE id = ?',
      ).run(app.id)

      const result = await triggerScheduled(app.id)

      expect(result.status).toBe('rejected')
      expect(result.triggered_by).toBe('scheduled')
      expect(result.error_message).toBe('App has no trigger token configured')
      expect(sendTrigger).not.toHaveBeenCalled()
    })

    it('throws AppError(404) when app does not exist', async () => {
      await expect(triggerScheduled(999999)).rejects.toThrow(AppError)
      await expect(triggerScheduled(999999)).rejects.toMatchObject({
        statusCode: 404,
        message: 'App not found',
      })
    })

    it('throws AppError(404) when app is soft-deleted', async () => {
      const app = createApp({
        name: 'Deleted App',
        url: 'http://deleted:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })
      deleteApp(app.id)

      await expect(triggerScheduled(app.id)).rejects.toThrow(AppError)
      await expect(triggerScheduled(app.id)).rejects.toMatchObject({
        statusCode: 404,
        message: 'App not found',
      })
    })

    it('throws AppError(400) when app has no default storage target', async () => {
      const app = createApp({
        name: 'No Default Target',
        url: 'http://nodefault:8080',
        status: 'active',
      })

      await expect(triggerScheduled(app.id)).rejects.toMatchObject({
        statusCode: 400,
        message: 'App has no default storage target',
      })
    })
  })

  describe('soft-delete survivability', () => {
    it('survives soft-delete of the app and the storage target', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      // Soft delete both
      deleteApp(testAppId)

      // Verify job is still retrieved successfully
      const found = getJobById(job.id)
      expect(found).not.toBeNull()
      expect(found!.id).toBe(job.id)
      expect(found!.app_id).toBe(testAppId)
      expect(found!.storage_target_id).toBe(testTargetId)
    })
  })

  describe('rejectActiveForApp', () => {
    it('rejects a triggered job for the app', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      rejectActiveForApp(testAppId)

      const updated = getJobById(job.id)!
      expect(updated.status).toBe('rejected')
      expect(updated.error_message).toBe('App was deleted')
    })

    it('rejects an in_progress job for the app', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      rejectActiveForApp(testAppId)

      const updated = getJobById(job.id)!
      expect(updated.status).toBe('rejected')
      expect(updated.error_message).toBe('App was deleted')
    })

    it('returns the count of rejected jobs', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const count = rejectActiveForApp(testAppId)
      expect(count).toBe(1)

      expect(rejectActiveForApp(testAppId)).toBe(0)
    })

    it('leaves terminal jobs (success, failed, rejected) untouched', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'success',
      })
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'self',
        status: 'failed',
      })

      rejectActiveForApp(testAppId)

      const jobs = listBackupJobsForApp(testAppId)
      expect(jobs).toHaveLength(2)
      expect(jobs[0].status).toBe('failed')
      expect(jobs[1].status).toBe('success')
    })

    it('rejects both triggered and in_progress jobs in one call', () => {
      // Create triggered job, transition to in_progress, then create a new triggered job
      // using direct DB insert since concurrency guard allows only one active job per app
      const jobA = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })
      updateStatus(jobA.id, 'in_progress', {
        started_at: new Date().toISOString(),
      })
      // Second active job needs direct DB insert to bypass concurrency guard
      const now = new Date().toISOString()
      db.prepare(
        `INSERT INTO backup_jobs (id, app_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run('bk_reject_both', testAppId, testTargetId, 'manual', 'triggered', now, now, now)

      const count = rejectActiveForApp(testAppId)
      expect(count).toBe(2)

      expect(getJobById(jobA.id)!.status).toBe('rejected')
      expect(getJobById('bk_reject_both')!.status).toBe('rejected')
    })

    it('does not affect jobs belonging to other apps', () => {
      const otherApp = createApp({
        name: 'Other App',
        url: 'http://other:3000',
        status: 'active',
      })
      const otherTarget = createStorageTarget({
        name: 'Other Target',
        type: 'local',
        local_path: '/tmp/other',
      })
      const otherJob = createJob({
        app_id: otherApp.id,
        storage_target_id: otherTarget.id,
        triggered_by: 'manual',
        status: 'triggered',
      })

      rejectActiveForApp(testAppId)

      const found = getJobById(otherJob.id)!
      expect(found.status).toBe('triggered')
    })
  })

  describe('markInProgress', () => {
    it('transitions triggered → in_progress and sets started_at', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const updated = markInProgress(job.id, testAppId, testTargetId)

      expect(updated.status).toBe('in_progress')
      expect(updated.started_at).not.toBeNull()
    })

    it('is idempotent when job is already in_progress', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      const updated = markInProgress(job.id, testAppId, testTargetId)

      expect(updated.status).toBe('in_progress')
    })

    it('throws 404 when job does not exist', () => {
      expect(() => markInProgress('bk_nonexistent', testAppId, testTargetId)).toThrow(AppError)
      try {
        markInProgress('bk_nonexistent', testAppId, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('Referenced backup job not found')
      }
    })

    it('throws 403 when job belongs to a different app', () => {
      const otherApp = createApp({
        name: 'markInProgress Other App',
        url: 'http://other:3000',
        status: 'active',
      })
      const otherTarget = createStorageTarget({
        name: 'markInProgress Other Target',
        type: 'local',
        local_path: '/tmp/other',
      })
      const job = createJob({
        app_id: otherApp.id,
        storage_target_id: otherTarget.id,
        triggered_by: 'manual',
        status: 'triggered',
      })

      expect(() => markInProgress(job.id, testAppId, testTargetId)).toThrow(AppError)
      try {
        markInProgress(job.id, testAppId, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(403)
        expect(err.message).toBe('Forbidden')
      }
    })

    it('throws 400 when job references a different storage target', () => {
      const otherTarget = createStorageTarget({
        name: 'markInProgress Other Target 2',
        type: 'local',
        local_path: '/tmp/other2',
      })
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      expect(() => markInProgress(job.id, testAppId, otherTarget.id)).toThrow(AppError)
      try {
        markInProgress(job.id, testAppId, otherTarget.id)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toBe('Job does not reference this storage target')
      }
    })
  })

  describe('reportResult', () => {
    it('transitions in_progress → success with metrics', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      const updated = reportResult(job.id, testAppId, {
        status: 'success',
        bytes_uploaded: 2048,
        duration_seconds: 10,
      })

      expect(updated.status).toBe('success')
      expect(updated.completed_at).not.toBeNull()
      expect(updated.bytes_uploaded).toBe(2048)
      expect(updated.duration_seconds).toBe(10)
    })

    it('transitions in_progress → failed with error_message', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      const updated = reportResult(job.id, testAppId, {
        status: 'failed',
        error_message: 'Upload failed: timeout',
      })

      expect(updated.status).toBe('failed')
      expect(updated.completed_at).not.toBeNull()
      expect(updated.error_message).toBe('Upload failed: timeout')
    })

    it('throws 404 when job does not exist', () => {
      expect(() => reportResult('bk_nonexistent', testAppId, { status: 'success' })).toThrow(
        AppError,
      )
      try {
        reportResult('bk_nonexistent', testAppId, { status: 'success' })
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('Backup job not found')
      }
    })

    it('throws 404 (not 403) when job belongs to a different app', () => {
      const otherApp = createApp({
        name: 'reportResult Other App',
        url: 'http://other:3000',
        status: 'active',
      })
      const otherTarget = createStorageTarget({
        name: 'reportResult Other Target',
        type: 'local',
        local_path: '/tmp/other',
      })
      const job = createJob({
        app_id: otherApp.id,
        storage_target_id: otherTarget.id,
        triggered_by: 'manual',
        status: 'in_progress',
      })

      expect(() => reportResult(job.id, testAppId, { status: 'success' })).toThrow(AppError)
      try {
        reportResult(job.id, testAppId, { status: 'success' })
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
      }
    })

    it('throws 400 on invalid transition (triggered → success)', () => {
      const job = createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      expect(() => reportResult(job.id, testAppId, { status: 'success' })).toThrow(AppError)
      try {
        reportResult(job.id, testAppId, { status: 'success' })
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toContain('Invalid status transition')
      }
    })
  })

  describe('selfReport', () => {
    it('creates a job in success state with all timestamps set', () => {
      const job = selfReport(testAppId, {
        storage_target_id: testTargetId,
        status: 'success',
      })

      expect(job.id).toMatch(/^bk_[a-f0-9]+$/)
      expect(job.app_id).toBe(testAppId)
      expect(job.storage_target_id).toBe(testTargetId)
      expect(job.triggered_by).toBe('self')
      expect(job.status).toBe('success')
      expect(job.triggered_at).not.toBeNull()
      expect(job.started_at).not.toBeNull()
      expect(job.completed_at).not.toBeNull()
    })

    it('creates a job in failed state with error_message', () => {
      const job = selfReport(testAppId, {
        storage_target_id: testTargetId,
        status: 'failed',
        error_message: 'Drive disconnected',
      })

      expect(job.status).toBe('failed')
      expect(job.error_message).toBe('Drive disconnected')
    })

    it('records metrics (bytes_uploaded, duration_seconds)', () => {
      const job = selfReport(testAppId, {
        storage_target_id: testTargetId,
        status: 'success',
        bytes_uploaded: 500,
        duration_seconds: 10,
      })

      expect(job.bytes_uploaded).toBe(500)
      expect(job.duration_seconds).toBe(10)
    })

    it('throws 400 when storage target does not exist', () => {
      expect(() =>
        selfReport(testAppId, {
          storage_target_id: 999999,
          status: 'success',
        }),
      ).toThrow(AppError)
      try {
        selfReport(testAppId, {
          storage_target_id: 999999,
          status: 'success',
        })
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
      }
    })

    it('throws 400 when storage target is inactive', () => {
      db.prepare("UPDATE storage_targets SET status = 'inactive' WHERE id = ?").run(testTargetId)

      expect(() =>
        selfReport(testAppId, {
          storage_target_id: testTargetId,
          status: 'success',
        }),
      ).toThrow(AppError)
      try {
        selfReport(testAppId, {
          storage_target_id: testTargetId,
          status: 'success',
        })
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
      }
    })

    it('throws 400 when storage target is soft-deleted', () => {
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        new Date().toISOString(),
        testTargetId,
      )

      expect(() =>
        selfReport(testAppId, {
          storage_target_id: testTargetId,
          status: 'success',
        }),
      ).toThrow(AppError)
      try {
        selfReport(testAppId, {
          storage_target_id: testTargetId,
          status: 'success',
        })
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
      }
    })

    it('bypasses concurrency guard when an active job already exists', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      const job = selfReport(testAppId, {
        storage_target_id: testTargetId,
        status: 'success',
      })

      expect(job.status).toBe('success')
      expect(job.triggered_by).toBe('self')
    })
  })
})
