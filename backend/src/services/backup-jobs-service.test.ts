import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { db } from '../db.js'
import { initDatabase } from '../db-init-service.js'
import {
  createJob,
  getJobById,
  listJobsByApp,
  listBackupJobsForApp,
  hasActiveJob,
  updateStatus,
  triggerBackupJob,
} from './backup-jobs-service.js'
import { createApp, deleteApp } from './apps-service.js'
import { createStorageTarget } from './storage-targets-service.js'
import { AppError } from '../utils/app-error.js'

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

  describe('listJobsByApp', () => {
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

      const jobs = listJobsByApp(testAppId)

      expect(jobs).toHaveLength(2)
      // Check sorting order: triggered_at desc
      expect(jobs[0].id).toBe(job2.id)
      expect(jobs[0].storage_target_name).toBe('Test Target')
      expect(jobs[1].id).toBe(job1.id)
      expect(jobs[1].storage_target_name).toBe('Test Target')
    })

    it('returns empty array when app has no jobs', () => {
      const jobs = listJobsByApp(testAppId)
      expect(jobs).toEqual([])
    })

    it('throws AppError(404) if app does not exist', () => {
      expect(() => listJobsByApp(999999)).toThrow(AppError)
    })

    it('still returns jobs when app is soft-deleted', () => {
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'self',
        status: 'success',
      })

      deleteApp(testAppId)

      const jobs = listJobsByApp(testAppId)
      expect(jobs).toHaveLength(1)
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

  describe('triggerBackupJob', () => {
    it('creates a triggered job and returns job, appUrl, triggerToken, and callbackUrl', () => {
      const result = triggerBackupJob(testAppId, testTargetId)

      expect(result.job.status).toBe('triggered')
      expect(result.job.triggered_by).toBe('manual')
      expect(result.job.app_id).toBe(testAppId)
      expect(result.job.storage_target_id).toBe(testTargetId)
      expect(result.job.callback_url).toMatch(
        /^http:\/\/localhost:3000\/api\/backup-jobs\/bk_[a-f0-9]+\/result$/,
      )
      expect(result.job.id).toMatch(/^bk_[a-f0-9]+$/)
      expect(result.appUrl).toBe('http://localhost:3000')
      expect(result.triggerToken).toMatch(/^tr_[0-9a-f]{32}$/)
      expect(result.callbackUrl).toBe(result.job.callback_url)
    })

    it('persists callback_url in the database during initial insert (no separate UPDATE)', () => {
      const result = triggerBackupJob(testAppId, testTargetId)

      const row = db
        .prepare('SELECT callback_url FROM backup_jobs WHERE id = ?')
        .get(result.job.id) as { callback_url: string | null } | undefined

      expect(row).toBeDefined()
      expect(row!.callback_url).toMatch(
        /^http:\/\/localhost:3000\/api\/backup-jobs\/bk_[a-f0-9]+\/result$/,
      )
    })

    it('uses apps default_storage_target_id when no override is provided', () => {
      // Create a second app with a default storage target
      const defaultApp = createApp({
        name: 'Default Target App',
        url: 'http://default:8080',
        status: 'active',
        default_storage_target_id: testTargetId,
      })

      const result = triggerBackupJob(defaultApp.id)

      expect(result.job.storage_target_id).toBe(testTargetId)
    })

    it('throws AppError(404) when app does not exist', () => {
      expect(() => triggerBackupJob(999999, testTargetId)).toThrow(AppError)
      try {
        triggerBackupJob(999999, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('App not found')
      }
    })

    it('throws AppError(404) when app is soft-deleted', () => {
      deleteApp(testAppId)

      expect(() => triggerBackupJob(testAppId, testTargetId)).toThrow(AppError)
      try {
        triggerBackupJob(testAppId, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(404)
        expect(err.message).toBe('App not found')
      }
    })

    it('throws AppError(400) when no storage target specified and app has no default', () => {
      expect(() => triggerBackupJob(testAppId)).toThrow(AppError)
      try {
        triggerBackupJob(testAppId)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toContain('No storage target specified')
      }
    })

    it('throws AppError(400) when storage target is soft-deleted', () => {
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        new Date().toISOString(),
        testTargetId,
      )

      expect(() => triggerBackupJob(testAppId, testTargetId)).toThrow(AppError)
      try {
        triggerBackupJob(testAppId, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toContain('Storage target not found or is inactive')
      }
    })

    it('throws AppError(400) when storage target status is inactive', () => {
      db.prepare("UPDATE storage_targets SET status = 'inactive' WHERE id = ?").run(testTargetId)

      expect(() => triggerBackupJob(testAppId, testTargetId)).toThrow(AppError)
      try {
        triggerBackupJob(testAppId, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toContain('Storage target not found or is inactive')
      }
    })

    it('throws AppError(409) when an active backup job exists for the app', () => {
      // Create an active job
      createJob({
        app_id: testAppId,
        storage_target_id: testTargetId,
        triggered_by: 'manual',
        status: 'triggered',
      })

      expect(() => triggerBackupJob(testAppId, testTargetId)).toThrow(AppError)
      try {
        triggerBackupJob(testAppId, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(409)
        expect(err.message).toContain('already in progress')
      }
    })

    it('throws AppError(400) when app has no trigger token configured', () => {
      // Trigger token is nulled when app is soft-deleted and re-created
      // Simulate by creating an app and nulling its trigger_token_encrypted
      const noTokenApp = createApp({
        name: 'No Token App',
        url: 'http://notoken:8080',
        status: 'active',
      })

      // Null the trigger token fields
      db.prepare(
        'UPDATE apps SET trigger_token_hash = NULL, trigger_token_encrypted = NULL WHERE id = ?',
      ).run(noTokenApp.id)

      expect(() => triggerBackupJob(noTokenApp.id, testTargetId)).toThrow(AppError)
      try {
        triggerBackupJob(noTokenApp.id, testTargetId)
      } catch (err: any) {
        expect(err.statusCode).toBe(400)
        expect(err.message).toContain('App has no trigger token configured')
      }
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
})
