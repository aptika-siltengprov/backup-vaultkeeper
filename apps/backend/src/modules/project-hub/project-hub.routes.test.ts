import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../test-utils/build-app.js'
import { db } from '../../db.js'

describe('Project Hub API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `project-hub-test-${Date.now()}@mail.local`
    const { createUser } = await import('../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Hub User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    db.prepare('DELETE FROM project_pins').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM projects').run()
    db.prepare('DELETE FROM storage_targets').run()
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated', async () => {
      expect((await request(app).get('/api/project-hub/summaries')).status).toBe(401)
      expect((await request(app).put('/api/project-hub/pins/1')).status).toBe(401)
      expect((await request(app).delete('/api/project-hub/pins/1')).status).toBe(401)
    })
  })

  describe('Pins', () => {
    it('pins and unpins a project for the current user', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Alpha', key: 'ALPHA' })
      expect(createRes.status).toBe(201)
      const projectId = createRes.body.id

      const pinRes = await request(app)
        .put(`/api/project-hub/pins/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(pinRes.status).toBe(200)

      const listRes = await request(app)
        .get('/api/project-hub/summaries')
        .set('Cookie', sessionCookie)
      expect(listRes.status).toBe(200)
      expect(listRes.body.projects).toHaveLength(1)
      expect(listRes.body.projects[0].id).toBe(projectId)
      expect(listRes.body.projects[0].pinned).toBe(true)

      const unpinRes = await request(app)
        .delete(`/api/project-hub/pins/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(unpinRes.status).toBe(200)

      const listAfterRes = await request(app)
        .get('/api/project-hub/summaries')
        .set('Cookie', sessionCookie)
      expect(listAfterRes.status).toBe(200)
      expect(listAfterRes.body.projects[0].pinned).toBe(false)
    })

    it('isolates pins per user', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Shared', key: 'SHR' })
      const projectId = createRes.body.id

      await request(app)
        .put(`/api/project-hub/pins/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      const otherEmail = `project-hub-other-${Date.now()}@mail.local`
      const { createUser } = await import('../../platform/index.js')
      await createUser({ email: otherEmail, password: 'password123', name: 'Other User' })
      const otherSignIn = await request(app)
        .post('/api/auth/ba/sign-in/email')
        .send({ email: otherEmail, password: 'password123' })
      const otherCookie = Array.isArray(otherSignIn.headers['set-cookie'])
        ? otherSignIn.headers['set-cookie'].join('; ')
        : otherSignIn.headers['set-cookie']

      const otherList = await request(app)
        .get('/api/project-hub/summaries')
        .set('Cookie', otherCookie)
      expect(otherList.status).toBe(200)
      expect(otherList.body.projects[0].pinned).toBe(false)
    })

    it('omits archived projects but preserves pins on restore, and cascades on permanent delete', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Archivable', key: 'ARC' })
      const projectId = createRes.body.id

      await request(app)
        .put(`/api/project-hub/pins/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      const archRes = await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })
      expect(archRes.status).toBe(200)
      const archivedList = await request(app)
        .get('/api/project-hub/summaries')
        .set('Cookie', sessionCookie)
      expect(archivedList.body.projects).toHaveLength(0)

      await request(app)
        .patch(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: false })
      const restoredList = await request(app)
        .get('/api/project-hub/summaries')
        .set('Cookie', sessionCookie)
      expect(restoredList.body.projects).toHaveLength(1)
      expect(restoredList.body.projects[0].pinned).toBe(true)

      await request(app)
        .delete(`/api/projects/${projectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      const pinCount = db
        .prepare('SELECT COUNT(*) as cnt FROM project_pins WHERE project_id = ?')
        .get(projectId) as { cnt: number }
      expect(pinCount.cnt).toBe(0)
    })
  })

  describe('Domain Summaries', () => {
    it('aggregates tasks summary and marks unconfigured backup/uptime', async () => {
      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Tasked', key: 'TSK' })
      const projectId = createRes.body.id

      await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Overdue WIP', status: 'in_progress', dueDate: '2020-01-01' })

      await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Finished', status: 'done' })

      await request(app)
        .post(`/api/projects/${projectId}/milestones`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'v1.0', targetDate: '2027-01-01' })

      const res = await request(app).get('/api/project-hub/summaries').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      const item = res.body.projects[0]
      expect(item.tasks.activeCount).toBe(1)
      expect(item.tasks.overdueCount).toBe(1)
      expect(item.tasks.inProgressCount).toBe(1)
      expect(item.tasks.nextMilestone?.title).toBe('v1.0')
      expect(item.backup.configured).toBe(false)
      expect(item.uptime.configured).toBe(false)
    })

    it('aggregates configured backup and uptime summaries', async () => {
      const targetInsert = db
        .prepare(
          `INSERT INTO storage_targets (name, type, local_path, created_at, updated_at)
           VALUES ('Local Vault', 'local', '/tmp/vault', datetime('now'), datetime('now'))`,
        )
        .run()
      const targetId = Number(targetInsert.lastInsertRowid)

      const createRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Prod', key: 'PRD', defaultStorageTargetId: targetId })
      const projectId = createRes.body.id

      db.prepare(
        `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, created_at, updated_at)
         VALUES ('job-1', ?, ?, 'manual', 'success', '2026-11-17T10:00:00.000Z', datetime('now'), datetime('now'))`,
      ).run(projectId, targetId)

      const svcRes = await request(app)
        .post(`/api/uptime/projects/${projectId}/services`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'API' })
      const serviceId = svcRes.body.id

      db.prepare(
        `INSERT INTO uptime_monitors (project_id, service_id, name, type, state, critical, created_at, updated_at)
         VALUES (?, ?, 'Health', 'http', 'UP', 1, datetime('now'), datetime('now'))`,
      ).run(projectId, serviceId)
      const downMon = db
        .prepare(
          `INSERT INTO uptime_monitors (project_id, service_id, name, type, state, critical, created_at, updated_at)
           VALUES (?, ?, 'DB', 'tcp', 'DOWN', 1, datetime('now'), datetime('now'))`,
        )
        .run(projectId, serviceId)
      db.prepare(
        `INSERT INTO uptime_incidents (monitor_id, title, severity, status, started_at, created_at, updated_at)
         VALUES (?, 'DB Down', 'down', 'open', datetime('now'), datetime('now'), datetime('now'))`,
      ).run(downMon.lastInsertRowid)

      const res = await request(app).get('/api/project-hub/summaries').set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      const item = res.body.projects[0]
      expect(item.backup.configured).toBe(true)
      expect(item.backup.lastJobStatus).toBe('success')
      expect(item.backup.defaultStorageTargetName).toBe('Local Vault')

      expect(item.uptime.configured).toBe(true)
      expect(item.uptime.health).toBe('down')
      expect(item.uptime.monitorsUp).toBe(1)
      expect(item.uptime.monitorsTotal).toBe(2)
      expect(item.uptime.openIncidents).toBe(1)
    })

    it('derives lastVerificationStatus and lastVerifiedAt from latest success job without affecting overdue', async () => {
      const t1 = '2026-01-01T10:00:00.000Z'
      const t2 = '2026-01-02T10:00:00.000Z'
      const t3 = '2026-01-03T10:00:00.000Z'

      const targetRes = db
        .prepare(
          `INSERT INTO storage_targets (name, type, created_at, updated_at)
           VALUES ('Verify Hub Target', 'local', ?, ?)`,
        )
        .run(t1, t1)
      const targetId = Number(targetRes.lastInsertRowid)

      const failedProjRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Hub Verify Failed', key: 'HVF' })
      const failedProjId = failedProjRes.body.id

      const unverifiedProjRes = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Hub Unverified', key: 'HUV' })
      const unverifiedProjId = unverifiedProjRes.body.id

      // Older job passed, newer job failed
      db.prepare(
        `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
         VALUES ('hub-vf-old', ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
      ).run(failedProjId, targetId, t1, t1, t1, t1)
      db.prepare(
        `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
         VALUES ('hub-vf-old', 'success', ?, NULL, 'system')`,
      ).run(t1)

      db.prepare(
        `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
         VALUES ('hub-vf-new', ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
      ).run(failedProjId, targetId, t2, t2, t2, t2)
      db.prepare(
        `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
         VALUES ('hub-vf-new', 'failed', ?, 'Corrupted', 'system')`,
      ).run(t2)

      // Unverified project: success job with no verification
      db.prepare(
        `INSERT INTO backup_jobs (id, project_id, storage_target_id, triggered_by, status, triggered_at, completed_at, created_at, updated_at)
         VALUES ('hub-uv-1', ?, ?, 'manual', 'success', ?, ?, ?, ?)`,
      ).run(unverifiedProjId, targetId, t1, t1, t1, t1)

      type ProjectSummaryRes = {
        id: number
        backup: {
          lastVerificationStatus: string | null
          lastVerifiedAt: string | null
          overdue: boolean
        }
      }

      const res1 = await request(app).get('/api/project-hub/summaries').set('Cookie', sessionCookie)
      expect(res1.status).toBe(200)
      const projects1 = res1.body.projects as ProjectSummaryRes[]
      const failedItem = projects1.find((p) => p.id === failedProjId)
      const unverifiedItem = projects1.find((p) => p.id === unverifiedProjId)

      expect(failedItem?.backup.lastVerificationStatus).toBe('failed')
      expect(failedItem?.backup.lastVerifiedAt).toBe(t2)
      expect(failedItem?.backup.overdue).toBe(false)

      expect(unverifiedItem?.backup.lastVerificationStatus).toBeNull()
      expect(unverifiedItem?.backup.lastVerifiedAt).toBeNull()

      // Subsequent passing verification flips status back to 'success'
      db.prepare(
        `INSERT INTO backup_file_verifications (backup_job_id, status, verified_at, error_message, verified_by)
         VALUES ('hub-vf-new', 'success', ?, NULL, 'user')`,
      ).run(t3)

      const res2 = await request(app).get('/api/project-hub/summaries').set('Cookie', sessionCookie)
      expect(res2.status).toBe(200)
      const projects2 = res2.body.projects as ProjectSummaryRes[]
      const recoveredItem = projects2.find((p) => p.id === failedProjId)
      expect(recoveredItem?.backup.lastVerificationStatus).toBe('success')
      expect(recoveredItem?.backup.lastVerifiedAt).toBe(t3)
    })
  })
})
