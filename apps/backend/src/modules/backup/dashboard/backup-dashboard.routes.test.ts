import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../../../db.js'
import { buildApp } from '../../../test-utils/build-app.js'

describe('GET /api/dashboard', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')
    const testEmail = `test-backup-dash-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Dashboard API User',
    })
    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })
    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  it('populates project identity without null app_name and omits archived projects', async () => {
    const now = new Date().toISOString()
    const activeProj = db
      .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .run('Dash Active Proj', 'DAP', now, now)
    const activeId = Number(activeProj.lastInsertRowid)

    const archivedProj = db
      .prepare(
        'INSERT INTO projects (name, key, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('Dash Archived Proj', 'DRP', now, now, now)
    const archivedId = Number(archivedProj.lastInsertRowid)

    const targetRes = db
      .prepare(
        'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
      )
      .run('Dash Target', 'local', now, now)
    const targetId = Number(targetRes.lastInsertRowid)

    const activeJobId = 'job-dash-active-1'
    const archivedJobId = 'job-dash-archived-1'

    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'in_progress', ?, ?, ?)`,
    ).run(activeJobId, activeId, targetId, now, now, now)

    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
       VALUES (?, NULL, ?, ?, 'manual', 'in_progress', ?, ?, ?)`,
    ).run(archivedJobId, archivedId, targetId, now, now, now)

    try {
      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)
      expect(res.status).toBe(200)

      const recentJobs = res.body.recent_jobs as {
        id: string
        project_name: string | null
        app_name: string | null
      }[]
      const activeJob = recentJobs.find((j) => j.id === activeJobId)
      expect(activeJob).toBeDefined()
      expect(activeJob?.project_name).toBe('Dash Active Proj')
      expect(activeJob?.app_name).toBe('Dash Active Proj')

      expect(recentJobs.find((j) => j.id === archivedJobId)).toBeUndefined()
      expect(res.body.active_jobs_count).toBeGreaterThanOrEqual(1)
    } finally {
      db.prepare('DELETE FROM backup_jobs WHERE id IN (?, ?)').run(activeJobId, archivedJobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(activeId, archivedId)
    }
  })

  it('includes overdue_projects for active projects and excludes archived projects', async () => {
    const oldCreated = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
    const overdueProjectId = Number(
      db
        .prepare(
          `INSERT INTO projects (name, key, emoji, overview_markdown, expected_backup_interval_hours, created_at, updated_at)
           VALUES ('Overdue App', 'OVD', '📦', '', 1, ?, ?)`,
        )
        .run(oldCreated, oldCreated).lastInsertRowid,
    )
    const archivedProjectId = Number(
      db
        .prepare(
          `INSERT INTO projects (name, key, emoji, overview_markdown, expected_backup_interval_hours, archived_at, created_at, updated_at)
           VALUES ('Archived Overdue', 'AOVD', '📦', '', 1, ?, ?, ?)`,
        )
        .run(oldCreated, oldCreated, oldCreated).lastInsertRowid,
    )

    try {
      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)
      expect(res.status).toBe(200)
      const overdueProjects = res.body.overdue_projects as Array<{
        id: number
        name: string
        overdue: boolean
        overdue_since: string | null
      }>
      expect(overdueProjects).toBeDefined()
      const found = overdueProjects.find((p) => p.id === overdueProjectId)
      expect(found).toBeDefined()
      expect(found?.overdue).toBe(true)
      expect(found?.overdue_since).toEqual(expect.any(String))
      expect(overdueProjects.find((p) => p.id === archivedProjectId)).toBeUndefined()
    } finally {
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(overdueProjectId, archivedProjectId)
    }
  })

  it('includes verification_failed_projects for active projects whose latest success job failed verification', async () => {
    const t1 = '2026-01-01T10:00:00.000Z'
    const t2 = '2026-01-02T10:00:00.000Z'
    const t3 = '2026-01-03T10:00:00.000Z'

    const targetId = Number(
      db
        .prepare(
          'INSERT INTO storage_targets (name, type, created_at, updated_at) VALUES (?, ?, ?, ?)',
        )
        .run('Verify Dash Target', 'local', t1, t1).lastInsertRowid,
    )

    const failedProjId = Number(
      db
        .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run('Verify Failed Proj', 'VFP', t1, t1).lastInsertRowid,
    )
    const passedProjId = Number(
      db
        .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run('Verify Passed Proj', 'VPP', t1, t1).lastInsertRowid,
    )
    const unverifiedProjId = Number(
      db
        .prepare('INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run('Unverified Proj', 'UVP', t1, t1).lastInsertRowid,
    )
    const archivedProjId = Number(
      db
        .prepare(
          'INSERT INTO projects (name, key, archived_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run('Archived Verify Proj', 'AVP', t1, t1, t1).lastInsertRowid,
    )

    // failedProj: older job passed, newer job failed -> should be flagged
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
       VALUES ('job-vf-old', NULL, ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
    ).run(failedProjId, targetId, t1, t1, t1, t1)
    db.prepare(
      `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
       VALUES ('job-vf-old', 'success', ?, NULL, 'system')`,
    ).run(t1)

    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
       VALUES ('job-vf-new', NULL, ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
    ).run(failedProjId, targetId, t2, t2, t2, t2)
    db.prepare(
      `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
       VALUES ('job-vf-new', 'failed', ?, 'File missing on target', 'system')`,
    ).run(t2)

    // passedProj: latest job passed
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
       VALUES ('job-vp-1', NULL, ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
    ).run(passedProjId, targetId, t1, t1, t1, t1)
    db.prepare(
      `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
       VALUES ('job-vp-1', 'success', ?, NULL, 'system')`,
    ).run(t1)

    // unverifiedProj: latest job has no verification
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
       VALUES ('job-uv-1', NULL, ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
    ).run(unverifiedProjId, targetId, t1, t1, t1, t1)

    // archivedProj: latest job failed verification, but archived
    db.prepare(
      `INSERT INTO backup_jobs (id, app_id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
       VALUES ('job-av-1', NULL, ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
    ).run(archivedProjId, targetId, t1, t1, t1, t1)
    db.prepare(
      `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
       VALUES ('job-av-1', 'failed', ?, 'Archived missing', 'system')`,
    ).run(t1)

    try {
      const res = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)
      expect(res.status).toBe(200)
      const failedList = res.body.verification_failed_projects as Array<{
        id: number
        name: string
        key: string
        backup_job_id: string
        verified_at: string
        error_message: string | null
      }>
      expect(failedList).toBeDefined()
      expect(failedList.find((p) => p.id === failedProjId)).toEqual({
        id: failedProjId,
        name: 'Verify Failed Proj',
        key: 'VFP',
        backup_job_id: 'job-vf-new',
        verified_at: t2,
        error_message: 'File missing on target',
      })
      expect(failedList.find((p) => p.id === passedProjId)).toBeUndefined()
      expect(failedList.find((p) => p.id === unverifiedProjId)).toBeUndefined()
      expect(failedList.find((p) => p.id === archivedProjId)).toBeUndefined()

      // Subsequent passing manual verification flips health back to success
      db.prepare(
        `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
         VALUES ('job-vf-new', 'success', ?, NULL, 'user')`,
      ).run(t3)

      const resAfter = await request(app).get('/api/dashboard').set('Cookie', sessionCookie)
      expect(resAfter.status).toBe(200)
      expect(
        (resAfter.body.verification_failed_projects as Array<{ id: number }>).find(
          (p) => p.id === failedProjId,
        ),
      ).toBeUndefined()
    } finally {
      db.prepare(
        "DELETE FROM backup_jobs WHERE id IN ('job-vf-old', 'job-vf-new', 'job-vp-1', 'job-uv-1', 'job-av-1')",
      ).run()
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id IN (?, ?, ?, ?)').run(
        failedProjId,
        passedProjId,
        unverifiedProjId,
        archivedProjId,
      )
    }
  })
})
