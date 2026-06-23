import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import { createApp } from '../services/apps-service.js'
import { createStorageTarget } from '../services/storage-targets-service.js'
import { createJob } from '../services/backup-jobs-service.js'

describe('Dashboard API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let testEmail: string

  beforeAll(async () => {
    app = await buildApp('full')

    testEmail = `dashboard-test-${Date.now()}@mail.local`
    const { createUser } = await import('../services/auth-service.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Dashboard Tester',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 for GET /api/dashboard without session cookie', async () => {
      const res = await request(app).get('/api/dashboard')
      expect(res.status).toBe(401)
    })
  })

  describe('GET /api/dashboard', () => {
    it('returns 200 with empty stats when no apps or targets exist', async () => {
      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body).toEqual({
        apps_count: 0,
        storage_targets_count: 0,
        recent_jobs: [],
        jobs_by_status: {
          success: 0,
          failed: 0,
          rejected: 0,
          in_progress: 0,
        },
        active_jobs_count: 0,
      })
    })

    it('returns correct counts with mix of active and soft-deleted apps/targets', async () => {
      // 1. Create active and deleted Apps
      createApp({ name: 'Active App 1', url: 'http://active1.com', status: 'active' })
      const appToSoftDelete = createApp({
        name: 'App to Delete',
        url: 'http://delete.com',
        status: 'active',
      })
      createApp({ name: 'Active App 2', url: 'http://active2.com', status: 'inactive' })

      // Soft delete App
      const now = new Date().toISOString()
      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(now, appToSoftDelete.id)

      // 2. Create active and deleted Storage Targets
      createStorageTarget({ name: 'Active Target 1', type: 'local', local_path: '/tmp/t1' })
      const targetToSoftDelete = createStorageTarget({
        name: 'Target to Delete',
        type: 'local',
        local_path: '/tmp/tdelete',
      })

      // Soft delete Target
      db.prepare("UPDATE storage_targets SET deleted_at = ?, status = 'inactive' WHERE id = ?").run(
        now,
        targetToSoftDelete.id,
      )

      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.apps_count).toBe(2)
      expect(res.body.storage_targets_count).toBe(1)
    })

    it('returns recent jobs sorted by triggered_at DESC and limited to 10', async () => {
      const activeApp = createApp({
        name: 'Active App',
        url: 'http://active.com',
        status: 'active',
      })
      const activeTarget = createStorageTarget({
        name: 'Active Target',
        type: 'local',
        local_path: '/tmp/t',
      })

      // Create 12 backup jobs with different triggered_at times
      for (let i = 1; i <= 12; i++) {
        // Triggered at sequential times, e.g. 2026-06-20T10:00:00.000Z, 2026-06-20T10:01:00.000Z, etc.
        const triggeredAt = new Date(Date.now() - (12 - i) * 60000).toISOString()
        createJob({
          id: `bk_job_${i}`,
          app_id: activeApp.id,
          storage_target_id: activeTarget.id,
          triggered_by: 'manual',
          status: 'success',
          triggered_at: triggeredAt,
        })
      }

      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.recent_jobs).toHaveLength(10)
      // The first returned job should be the latest (job 12)
      expect(res.body.recent_jobs[0].id).toBe('bk_job_12')
      expect(res.body.recent_jobs[0].app_name).toBe('Active App')
      expect(res.body.recent_jobs[0].storage_target_name).toBe('Active Target')
      // The last returned job should be job 3 (since 1 and 2 are excluded due to the limit)
      expect(res.body.recent_jobs[9].id).toBe('bk_job_3')
    })

    it('jobs-by-status counts are accurate within a 7-day window and groups triggered/in_progress', async () => {
      const activeApp = createApp({
        name: 'Active App',
        url: 'http://active.com',
        status: 'active',
      })
      const activeApp2 = createApp({
        name: 'Active App 2',
        url: 'http://active2.com',
        status: 'active',
      })
      const activeApp3 = createApp({
        name: 'Active App 3',
        url: 'http://active3.com',
        status: 'active',
      })
      const activeTarget = createStorageTarget({
        name: 'Active Target',
        type: 'local',
        local_path: '/tmp/t',
      })

      const now = Date.now()
      const oneDay = 24 * 60 * 60 * 1000

      // 1. Jobs inside 7-day window:
      // success (1 day ago)
      createJob({
        id: 'bk_1',
        app_id: activeApp.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'success',
        triggered_at: new Date(now - oneDay).toISOString(),
      })
      // failed (2 days ago)
      createJob({
        id: 'bk_2',
        app_id: activeApp.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'failed',
        triggered_at: new Date(now - 2 * oneDay).toISOString(),
      })
      // rejected (3 days ago)
      createJob({
        id: 'bk_3',
        app_id: activeApp.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'rejected',
        triggered_at: new Date(now - 3 * oneDay).toISOString(),
      })
      // in_progress (4 days ago) - app 2
      createJob({
        id: 'bk_4',
        app_id: activeApp2.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'in_progress',
        triggered_at: new Date(now - 4 * oneDay).toISOString(),
      })
      // triggered (5 days ago) - app 3
      createJob({
        id: 'bk_5',
        app_id: activeApp3.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'triggered',
        triggered_at: new Date(now - 5 * oneDay).toISOString(),
      })

      // 2. Job outside 7-day window (8 days ago) - should NOT count
      createJob({
        id: 'bk_out',
        app_id: activeApp.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'success',
        triggered_at: new Date(now - 8 * oneDay).toISOString(),
      })

      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.jobs_by_status).toEqual({
        success: 1,
        failed: 1,
        rejected: 1,
        in_progress: 2, // 1 in_progress + 1 triggered
      })
      expect(res.body.active_jobs_count).toBe(2) // 1 in_progress + 1 triggered active right now
    })

    it('filters out jobs for soft-deleted apps', async () => {
      const activeApp = createApp({
        name: 'Active App',
        url: 'http://active.com',
        status: 'active',
      })
      const appToSoftDelete = createApp({
        name: 'Soft Deleted App',
        url: 'http://deleted.com',
        status: 'active',
      })
      const activeTarget = createStorageTarget({
        name: 'Active Target',
        type: 'local',
        local_path: '/tmp/t',
      })

      // Job for active app
      createJob({
        id: 'bk_active',
        app_id: activeApp.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'success',
        triggered_at: new Date().toISOString(),
      })

      // Job for app that will be soft-deleted
      createJob({
        id: 'bk_deleted_app',
        app_id: appToSoftDelete.id,
        storage_target_id: activeTarget.id,
        triggered_by: 'manual',
        status: 'success',
        triggered_at: new Date().toISOString(),
      })

      // Soft delete App
      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        appToSoftDelete.id,
      )

      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body.recent_jobs).toHaveLength(1)
      expect(res.body.recent_jobs[0].id).toBe('bk_active')
      expect(res.body.jobs_by_status.success).toBe(1)
    })
  })
})
