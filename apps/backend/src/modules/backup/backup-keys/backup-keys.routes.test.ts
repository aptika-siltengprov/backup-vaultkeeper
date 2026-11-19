import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Backup Keys API Endpoints', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    app = await buildApp('full')

    const testEmail = `test-backup-keys-${Date.now()}@mail.local`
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
    db.prepare('DELETE FROM backup_keys').run()
    db.prepare('DELETE FROM projects').run()
  })

  async function createProject(name: string, key: string) {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name, key })
    expect(res.status).toBe(201)
    return res.body as { id: number; name: string; key: string }
  }

  it('creates, lists, and revokes per-project backup keys', async () => {
    const project = await createProject('Backup App', 'BKA')

    const createRes = await request(app)
      .post(`/api/projects/${project.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'CI Runner' })

    expect(createRes.status).toBe(201)
    expect(createRes.body).toMatchObject({
      project_id: project.id,
      label: 'CI Runner',
    })
    expect(typeof createRes.body.key).toBe('string')
    expect(createRes.body.key.length).toBeGreaterThan(10)

    const listRes = await request(app)
      .get(`/api/projects/${project.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(listRes.status).toBe(200)
    expect(listRes.body).toHaveLength(1)
    expect(listRes.body[0]).toMatchObject({
      id: createRes.body.id,
      project_id: project.id,
      label: 'CI Runner',
      revoked_at: null,
    })

    const revokeRes = await request(app)
      .delete(`/api/projects/${project.id}/backup-keys/${createRes.body.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(revokeRes.status).toBe(204)

    const afterRevoke = await request(app)
      .get(`/api/projects/${project.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(afterRevoke.body[0].revoked_at).not.toBeNull()
  })

  it('lists global backup keys across active projects only with project_id, project_name, and project_key', async () => {
    const active = await createProject('Active App', 'ACT')
    const archived = await createProject('Archived App', 'ARC')

    await request(app)
      .post(`/api/projects/${active.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Active Key' })

    await request(app)
      .post(`/api/projects/${archived.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Archived Key' })

    const archiveRes = await request(app)
      .patch(`/api/projects/${archived.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })
    expect(archiveRes.status).toBe(200)

    const globalRes = await request(app)
      .get('/api/backup-keys')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(globalRes.status).toBe(200)
    expect(globalRes.body).toHaveLength(1)
    expect(globalRes.body[0]).toMatchObject({
      project_id: active.id,
      project_name: 'Active App',
      project_key: 'ACT',
      label: 'Active Key',
    })
  })

  it('rejects creating or revoking backup keys on an archived project', async () => {
    const project = await createProject('Archived Key Project', 'AKP')
    const createRes = await request(app)
      .post(`/api/projects/${project.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Before Archive' })
    expect(createRes.status).toBe(201)
    const keyId = createRes.body.id

    const archiveRes = await request(app)
      .patch(`/api/projects/${project.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })
    expect(archiveRes.status).toBe(200)

    const createBlocked = await request(app)
      .post(`/api/projects/${project.id}/backup-keys`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'While Archived' })
    expect(createBlocked.status).toBe(400)
    expect(createBlocked.body.message).toBe(
      'Cannot modify an archived project until it is restored',
    )

    const revokeBlocked = await request(app)
      .delete(`/api/projects/${project.id}/backup-keys/${keyId}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(revokeBlocked.status).toBe(400)
    expect(revokeBlocked.body.message).toBe(
      'Cannot modify an archived project until it is restored',
    )
  })
})
