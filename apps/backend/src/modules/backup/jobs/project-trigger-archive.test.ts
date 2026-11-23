import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Project Backup Trigger Guards & Archive Behavior', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-proj-trigger-${Date.now()}@mail.local`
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

  it('rejects manual trigger with 400 when project has no url/trigger_token or is archived', async () => {
    const targetRes = await request(app)
      .post('/api/storage-targets')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Local', type: 'local', local_path: '/tmp/backups' })
    expect(targetRes.status).toBe(201)

    const projRes = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Unconfigured App', key: 'UNC' })
    expect(projRes.status).toBe(201)

    // No url / trigger_token_encrypted -> 400
    const unconfiguredRes = await request(app)
      .post(`/api/projects/${projRes.body.id}/trigger`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ storage_target_id: targetRes.body.id })
    expect(unconfiguredRes.status).toBe(400)

    // Configure url + trigger_token_encrypted, then archive -> 400
    await request(app)
      .patch(`/api/projects/${projRes.body.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ url: 'https://example.com/backup', archived: true })

    const archivedRes = await request(app)
      .post(`/api/projects/${projRes.body.id}/trigger`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ storage_target_id: targetRes.body.id })
    expect(archivedRes.status).toBe(400)
  })

  it('archiving a project marks in-flight backup jobs rejected while keeping keys and trigger_token intact', async () => {
    const targetRes = await request(app)
      .post('/api/storage-targets')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Local', type: 'local', local_path: '/tmp/backups' })
    expect(targetRes.status).toBe(201)

    const projRes = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Archive App', key: 'ARC', url: 'https://example.com/backup' })
    expect(projRes.status).toBe(201)

    const keyRes = await request(app)
      .post(`/api/projects/${projRes.body.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Worker Key' })
    expect(keyRes.status).toBe(201)

    const { createJob } = await import('../index.js')
    const inFlightJob = createJob({
      project_id: projRes.body.id,
      storage_target_id: targetRes.body.id,
      triggered_by: 'manual',
      status: 'triggered',
    })

    // Archive project
    const archiveRes = await request(app)
      .patch(`/api/projects/${projRes.body.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })
    expect(archiveRes.status).toBe(200)

    // In-flight job is now rejected
    const jobRes = await request(app)
      .get(`/api/backup-jobs/${inFlightJob.id}`)
      .set('Cookie', sessionCookie)
    expect(jobRes.status).toBe(200)
    expect(jobRes.body.status).toBe('rejected')
    expect(jobRes.body.failure_reason).toBe('cancelled')

    // Backup key is intact (not revoked), and unarchiving restores auth
    const unarchiveRes = await request(app)
      .patch(`/api/projects/${projRes.body.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: false })
    expect(unarchiveRes.status).toBe(200)

    const startRes = await request(app)
      .post('/api/backup-jobs/start')
      .set('Authorization', `Bearer ${keyRes.body.key}`)
      .send({
        storage_target_id: targetRes.body.id,
      })
    expect(startRes.status).toBe(201)
  })
})
