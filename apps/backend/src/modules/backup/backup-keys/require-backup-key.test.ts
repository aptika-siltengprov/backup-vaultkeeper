import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('requireBackupKey & Client Backup Job Flows', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-backup-key-auth-${Date.now()}@mail.local`
    const { createUser } = await import('../../../platform/index.js')
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'API User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : cookies
  })

  beforeEach(() => {
    db.prepare('DELETE FROM backup_jobs').run()
    db.prepare('DELETE FROM backup_keys').run()
    db.prepare('DELETE FROM storage_targets').run()
    db.prepare('DELETE FROM projects').run()
  })

  async function createProjectAndKey(name: string, key: string) {
    const projRes = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name, key })
    expect(projRes.status).toBe(201)

    const keyRes = await request(app)
      .post(`/api/projects/${projRes.body.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Agent Key' })
    expect(keyRes.status).toBe(201)

    return {
      project: projRes.body as { id: number; name: string; key: string },
      rawKey: keyRes.body.key as string,
      keyId: keyRes.body.id as number,
    }
  }

  async function createLocalStorageTarget(name: string) {
    const res = await request(app)
      .post('/api/storage-targets')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({
        name,
        type: 'local',
        local_path: '/tmp/backups',
      })
    expect(res.status).toBe(201)
    return res.body as { id: number }
  }

  it('rejects missing, invalid, and revoked backup keys with 401, and archived project keys with 403', async () => {
    const { project, rawKey, keyId } = await createProjectAndKey('Auth App', 'AUT')
    const target = await createLocalStorageTarget('Local Target')

    // Missing header -> 401
    const missingRes = await request(app)
      .post('/api/backup-jobs/report')
      .send({ storage_target_id: target.id })
    expect(missingRes.status).toBe(401)

    // Invalid key -> 401
    const invalidRes = await request(app)
      .post('/api/backup-jobs/report')
      .set('Authorization', 'Bearer invalid-key-value')
      .send({ storage_target_id: target.id })
    expect(invalidRes.status).toBe(401)

    // Archived project -> 403
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })

    const archivedRes = await request(app)
      .post('/api/backup-jobs/report')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ storage_target_id: target.id })
    expect(archivedRes.status).toBe(403)

    // Unarchive restores auth
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: false })

    // Revoked key -> 401
    await request(app)
      .delete(`/api/projects/${project.id}/backup-keys/${keyId}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    const revokedRes = await request(app)
      .post('/api/backup-jobs/report')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({ storage_target_id: target.id })
    expect(revokedRes.status).toBe(401)
  })

  it('allows self-report, credential fetch, and result reporting without webhook url, and updates last_used_at', async () => {
    const { project, rawKey, keyId } = await createProjectAndKey('Client App', 'CLI')
    const target = await createLocalStorageTarget('Client Target')

    // Self-report without webhook url
    const reportRes = await request(app)
      .post('/api/backup-jobs/report')
      .set('Authorization', `Bearer ${rawKey}`)
      .send({
        storage_target_id: target.id,
        status: 'success',
        bytes_uploaded: 1024,
        duration_seconds: 1.5,
      })

    expect(reportRes.status).toBe(201)
    expect(reportRes.body).toMatchObject({
      project_id: project.id,
      project_name: 'Client App',
      storage_target_id: target.id,
      triggered_by: 'self',
      status: 'success',
    })

    // Verify last_used_at updated
    const keysRes = await request(app)
      .get(`/api/projects/${project.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    const usedKey = (keysRes.body as Array<{ id: number; last_used_at: string | null }>).find(
      (k) => k.id === keyId,
    )
    expect(usedKey?.last_used_at).not.toBeNull()

    // Fetch storage target credentials without job_id
    const credRes = await request(app)
      .get(`/api/storage-targets/${target.id}/credentials`)
      .set('Authorization', `Bearer ${rawKey}`)
    expect(credRes.status).toBe(200)

    // Active job flow: credential fetch marks in_progress, then report result
    const { createJob } = await import('../index.js')
    const activeJob = createJob({
      project_id: project.id,
      storage_target_id: target.id,
      triggered_by: 'manual',
      status: 'triggered',
    })

    const activeCredRes = await request(app)
      .get(`/api/storage-targets/${target.id}/credentials?job_id=${activeJob.id}`)
      .set('Authorization', `Bearer ${rawKey}`)
    expect(activeCredRes.status).toBe(200)

    // Report result
    const resultRes = await request(app)
      .post(`/api/backup-jobs/${activeJob.id}/result`)
      .set('Authorization', `Bearer ${rawKey}`)
      .send({
        status: 'success',
        bytes_uploaded: 1024,
        duration_seconds: 1.5,
      })
    expect(resultRes.status).toBe(200)
    expect(resultRes.body).toMatchObject({
      id: activeJob.id,
      project_id: project.id,
      project_name: 'Client App',
      status: 'success',
    })

    // Dashboard payload references project_id and project_name
    const dashRes = await request(app)
      .get('/api/dashboard')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(dashRes.status).toBe(200)
    expect(dashRes.body.recent_jobs[0]).toMatchObject({
      project_id: project.id,
      project_name: 'Client App',
    })
  })
})
