import { describe, it, expect, beforeAll, vi } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../../../db.js'
import { buildApp } from '../../../test-utils/build-app.js'
import { config } from '../../../config/index.js'
import { encrypt } from '../../../utils/encryption.js'

vi.mock('../apps/trigger-sender.js', () => ({
  sendTrigger: vi.fn().mockResolvedValue({
    success: false,
    status: 502,
    error: 'Upstream returned 502',
  }),
}))

describe('GET /api/backup-jobs', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')
    const testEmail = `test-backup-jobs-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Jobs API User',
    })
    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })
    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  it('filters solely on project_id and excludes archived projects', async () => {
    const now = new Date().toISOString()
    const activeProj = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Jobs Active Proj', 'JAP', now, now)
    const activeId = Number(activeProj.lastInsertRowid)

    const archivedProj = db
      .prepare(
        'INSERT INTO projects (name, key, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('Jobs Archived Proj', 'JRP', now, now, now)
    const archivedId = Number(archivedProj.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('Jobs Target', 'local', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const jobByProject = 'job-list-proj-1'
    const jobByLegacyAppOnly = 'job-list-legacy-1'
    const jobArchived = 'job-list-archived-1'

    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, ?, ?)`,
    ).run(jobByProject, activeId, targetId, now, now, now)

    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, ?, NULL, ?, 'manual', 'success', ?, ?, ?)`,
    ).run(jobByLegacyAppOnly, activeId, targetId, now, now, now)

    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'success', ?, ?, ?)`,
    ).run(jobArchived, archivedId, targetId, now, now, now)

    try {
      const res = await request(app)
        .get(`/api/backup-jobs?app_id=${activeId}`)
        .set('Cookie', sessionCookie)
      expect(res.status).toBe(200)
      const ids = (res.body as { id: string }[]).map((j) => j.id)
      expect(ids).toContain(jobByProject)
      expect(ids).not.toContain(jobByLegacyAppOnly)

      const archivedRes = await request(app)
        .get(`/api/backup-jobs?app_id=${archivedId}`)
        .set('Cookie', sessionCookie)
      expect(archivedRes.status).toBe(404)
    } finally {
      db.prepare('DELETE FROM backup_jobs WHERE id IN (?, ?, ?)').run(
        jobByProject,
        jobByLegacyAppOnly,
        jobArchived,
      )
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(activeId, archivedId)
    }
  })

  it('sets failure_reason=cancelled when cancelling an active job and trigger_rejected when trigger fails', async () => {
    const now = new Date().toISOString()
    const encryptedToken = encrypt('trig_test_secret', config.betterAuthSecret)
    const projRes = db
      .prepare(
        'INSERT INTO projects (name, key, url, trigger_token_encrypted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run('Failure Reason Proj', 'FRP', 'https://example.com/backup', encryptedToken, now, now)
    const projId = Number(projRes.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('FRP Target', 'local', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const cancelJobId = `job-cancel-reason-${Date.now()}`
    let triggeredJobId: string | undefined

    try {
      db.prepare(
        `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, started_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'manual', 'in_progress', ?, ?, ?, ?)`,
      ).run(cancelJobId, projId, projId, targetId, now, now, now, now)

      const cancelRes = await request(app)
        .post(`/api/backup-jobs/${cancelJobId}/cancel?app_id=${projId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(cancelRes.status).toBe(200)
      expect(cancelRes.body.status).toBe('failed')
      expect(cancelRes.body.failure_reason).toBe('cancelled')

      const triggerRes = await request(app)
        .post('/api/backup-jobs/trigger')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ app_id: projId, storage_target_id: targetId })
      expect(triggerRes.status).toBe(502)
      triggeredJobId = triggerRes.body.id
      expect(triggerRes.body.status).toBe('rejected')
      expect(triggerRes.body.failure_reason).toBe('trigger_rejected')
    } finally {
      if (triggeredJobId) {
        db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(triggeredJobId)
      }
      db.prepare('DELETE FROM backup_jobs WHERE id = ?').run(cancelJobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id = ?').run(projId)
    }
  })
})
