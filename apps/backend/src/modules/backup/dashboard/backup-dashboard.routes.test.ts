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
      expect(res.body.active_jobs_count).toBe(1)
    } finally {
      db.prepare('DELETE FROM backup_jobs WHERE id IN (?, ?)').run(activeJobId, archivedJobId)
      db.prepare('DELETE FROM storage_targets WHERE id = ?').run(targetId)
      db.prepare('DELETE FROM projects WHERE id IN (?, ?)').run(activeId, archivedId)
    }
  })
})
