import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'

describe('Agent Keys & Tasks Agent API', () => {
  let app: Express
  let user1Cookie: string
  let user2Cookie: string

  beforeAll(async () => {
    app = await buildApp('full')
    const { createUser } = await import('../../../platform/index.js')

    const ts = Date.now()
    const email1 = `agent-user1-${ts}@mail.local`
    const email2 = `agent-user2-${ts}@mail.local`
    await createUser({ email: email1, password: 'password123', name: 'User One' })
    await createUser({ email: email2, password: 'password123', name: 'User Two' })

    const signIn1 = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: email1, password: 'password123' })
    user1Cookie = Array.isArray(signIn1.headers['set-cookie'])
      ? signIn1.headers['set-cookie'].join('; ')
      : signIn1.headers['set-cookie']

    const signIn2 = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: email2, password: 'password123' })
    user2Cookie = Array.isArray(signIn2.headers['set-cookie'])
      ? signIn2.headers['set-cookie'].join('; ')
      : signIn2.headers['set-cookie']
  })

  beforeEach(() => {
    db.prepare('DELETE FROM agent_keys').run()
    db.prepare('DELETE FROM subtasks').run()
    db.prepare('DELETE FROM tasks').run()
    db.prepare('DELETE FROM milestones').run()
    db.prepare('DELETE FROM task_labels').run()
    db.prepare('DELETE FROM projects').run()
  })

  async function createProject(name: string, key: string) {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name, key })
    expect(res.status).toBe(201)
    return res.body as { id: number; name: string; key: string }
  }

  async function createAgentKey(
    cookie: string,
    body: Record<string, unknown>,
  ): Promise<{ id: number; key: string; key_prefix: string }> {
    const res = await request(app)
      .post('/api/agent-keys')
      .set('Cookie', cookie)
      .set('Origin', 'http://localhost:5173')
      .send(body)
    expect(res.status).toBe(201)
    return res.body as { id: number; key: string; key_prefix: string }
  }

  it('creates, lists, isolates per-user, and revokes agent keys', async () => {
    const created = await createAgentKey(user1Cookie, {
      label: 'Cursor Agent',
      expiresInSeconds: 3600,
    })

    expect(created.key).toMatch(/^mw_ag_/)
    expect(created.key_prefix).toBe(created.key.slice(0, 10))

    // Duplicate label for same user fails
    const dupRes = await request(app)
      .post('/api/agent-keys')
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Cursor Agent', expiresInSeconds: 3600 })
    expect(dupRes.status).toBe(400)

    // User 1 sees their key; User 2 does not
    const list1 = await request(app).get('/api/agent-keys').set('Cookie', user1Cookie)
    expect(list1.status).toBe(200)
    expect(list1.body).toHaveLength(1)

    const list2 = await request(app).get('/api/agent-keys').set('Cookie', user2Cookie)
    expect(list2.status).toBe(200)
    expect(list2.body).toHaveLength(0)

    // Revoke
    const revokeRes = await request(app)
      .delete(`/api/agent-keys/${created.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
    expect(revokeRes.status).toBe(204)

    // Revoked key is rejected with 401 on Tasks API
    const taskListRes = await request(app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${created.key}`)
    expect(taskListRes.status).toBe(401)
  })

  it('rejects missing expiration, past expiration, or TTL exceeding max days', async () => {
    const missing = await request(app)
      .post('/api/agent-keys')
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'No Expiry' })
    expect(missing.status).toBe(400)

    const past = await request(app)
      .post('/api/agent-keys')
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Past Expiry', expiresAt: '2020-01-01T00:00:00.000Z' })
    expect(past.status).toBe(400)

    const tooLong = await request(app)
      .post('/api/agent-keys')
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ label: 'Too Long', expiresInSeconds: 60 * 60 * 24 * 365 })
    expect(tooLong.status).toBe(400)
  })

  it('allows Tasks CRUD & subtask delete while blocking Permanent Delete, Project mutations, and non-Tasks endpoints', async () => {
    const project = await createProject('Alpha', 'ALP')
    const { key } = await createAgentKey(user1Cookie, {
      label: 'Tasks Bot',
      expiresInSeconds: 3600,
    })

    // Create task
    const createTaskRes = await request(app)
      .post(`/api/projects/${project.id}/tasks`)
      .set('Authorization', `Bearer ${key}`)
      .send({ title: 'Build API', type: 'feature' })
    expect(createTaskRes.status).toBe(201)
    const taskId = createTaskRes.body.id as number

    // Update task
    const patchTaskRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${key}`)
      .send({ status: 'in_progress' })
    expect(patchTaskRes.status).toBe(200)
    expect(patchTaskRes.body.status).toBe('in_progress')

    // Create + delete subtask (allowed)
    const subRes = await request(app)
      .post(`/api/tasks/${taskId}/subtasks`)
      .set('Authorization', `Bearer ${key}`)
      .send({ title: 'Step 1' })
    expect(subRes.status).toBe(201)
    const delSubRes = await request(app)
      .delete(`/api/subtasks/${subRes.body.id}`)
      .set('Authorization', `Bearer ${key}`)
    expect(delSubRes.status).toBe(204)

    // Blocked: Permanent Delete on Task (403)
    const delTaskRes = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${key}`)
    expect(delTaskRes.status).toBe(403)

    // Blocked: Project mutation (403)
    const createProjRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${key}`)
      .send({ name: 'Rogue', key: 'ROG' })
    expect(createProjRes.status).toBe(403)

    // Blocked: Milestone delete (403)
    const msRes = await request(app)
      .post(`/api/projects/${project.id}/milestones`)
      .set('Authorization', `Bearer ${key}`)
      .send({ name: 'v1.0' })
    expect(msRes.status).toBe(201)
    const delMsRes = await request(app)
      .delete(`/api/milestones/${msRes.body.id}`)
      .set('Authorization', `Bearer ${key}`)
    expect(delMsRes.status).toBe(403)

    // Blocked: Non-Tasks endpoints (/api/agent-keys, /api/backup-keys, /api/users) -> 401
    expect(
      (await request(app).get('/api/agent-keys').set('Authorization', `Bearer ${key}`)).status,
    ).toBe(401)
    expect(
      (await request(app).get('/api/backup-keys').set('Authorization', `Bearer ${key}`)).status,
    ).toBe(401)
  })

  it('enforces projectIds allowlist on lists and single-resource routes', async () => {
    const p1 = await createProject('Allowed', 'ALW')
    const p2 = await createProject('Restricted', 'RST')

    // Create a task in each project as human user
    const t1 = await request(app)
      .post(`/api/projects/${p1.id}/tasks`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title: 'Task 1' })
    const t2 = await request(app)
      .post(`/api/projects/${p2.id}/tasks`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title: 'Task 2' })
    expect(t1.status).toBe(201)
    expect(t2.status).toBe(201)

    const { key } = await createAgentKey(user1Cookie, {
      label: 'Scoped Agent',
      expiresInSeconds: 3600,
      projectIds: [p1.id],
    })

    // Cross-project lists only return p1
    const projectsRes = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${key}`)
    expect(projectsRes.status).toBe(200)
    expect((projectsRes.body as Array<{ id: number }>).map((p) => p.id)).toEqual([p1.id])

    const tasksRes = await request(app).get('/api/tasks').set('Authorization', `Bearer ${key}`)
    expect(tasksRes.status).toBe(200)
    expect((tasksRes.body as Array<{ projectId: number }>).map((t) => t.projectId)).toEqual([p1.id])

    // Out-of-scope project/task returns 403
    expect(
      (await request(app).get(`/api/projects/${p2.id}/tasks`).set('Authorization', `Bearer ${key}`))
        .status,
    ).toBe(403)
    expect(
      (await request(app).get(`/api/tasks/${t2.body.id}`).set('Authorization', `Bearer ${key}`))
        .status,
    ).toBe(403)
  })

  it('enforces custom per-key rate limits', async () => {
    const { key } = await createAgentKey(user1Cookie, {
      label: 'Rate Limited Bot',
      expiresInSeconds: 3600,
      rateLimitMax: 2,
      rateLimitWindowSeconds: 60,
    })

    const r1 = await request(app).get('/api/tasks').set('Authorization', `Bearer ${key}`)
    const r2 = await request(app).get('/api/tasks').set('Authorization', `Bearer ${key}`)
    const r3 = await request(app).get('/api/tasks').set('Authorization', `Bearer ${key}`)

    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)
    expect(r3.status).toBe(429)
  })
})
