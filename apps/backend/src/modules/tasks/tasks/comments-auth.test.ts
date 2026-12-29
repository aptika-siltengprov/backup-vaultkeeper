import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../../../test-utils/build-app.js'
import { db } from '../../../db.js'
import { clearTaskManagerTables } from '../../../test-utils/task-manager-helpers.js'

async function signIn(app: Express, email: string, password: string): Promise<string> {
  const res = await request(app).post('/api/auth/ba/sign-in/email').send({ email, password })
  expect(res.status).toBe(200)
  const cookies = res.headers['set-cookie']
  return Array.isArray(cookies) ? cookies.join('; ') : cookies
}

describe('Task Comments API (auth & Agent Keys)', () => {
  let app: Express
  let user1Cookie: string
  let user2Cookie: string
  let user1Id: string

  beforeAll(async () => {
    app = await buildApp('full')
    const { createUser } = await import('../../../platform/index.js')

    const ts = Date.now()
    const email1 = `comments-auth-u1-${ts}@mail.local`
    const email2 = `comments-auth-u2-${ts}@mail.local`
    await createUser({ email: email1, password: 'password123', name: 'Alice Operator' })
    await createUser({ email: email2, password: 'password123', name: 'Bob Reviewer' })

    const row1 = db.prepare('SELECT id FROM user WHERE email = ?').get(email1) as { id: string }
    user1Id = row1.id

    user1Cookie = await signIn(app, email1, 'password123')
    user2Cookie = await signIn(app, email2, 'password123')
  })

  beforeEach(() => {
    db.prepare('DELETE FROM task_comments').run()
    db.prepare('DELETE FROM agent_keys').run()
    clearTaskManagerTables()
  })

  async function createProject(name: string, key: string) {
    const res = await request(app)
      .post('/api/projects')
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name, key })
    expect(res.status).toBe(201)
    return res.body as { id: number; key: string }
  }

  async function createTask(projectId: number, title: string) {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title })
    expect(res.status).toBe(201)
    return res.body as { id: number; taskKey: string }
  }

  async function createAgentKey(cookie: string, body: Record<string, unknown>) {
    const res = await request(app)
      .post('/api/agent-keys')
      .set('Cookie', cookie)
      .set('Origin', 'http://localhost:5173')
      .send(body)
    expect(res.status).toBe(201)
    return res.body as { id: number; key: string; label: string }
  }

  it('rejects unauthenticated requests with 401', async () => {
    expect((await request(app).get('/api/tasks/1/comments')).status).toBe(401)
    expect(
      (await request(app).post('/api/tasks/1/comments').send({ bodyMarkdown: 'Hi' })).status,
    ).toBe(401)
    expect(
      (await request(app).patch('/api/comments/1').send({ bodyMarkdown: 'Edit' })).status,
    ).toBe(401)
    expect((await request(app).delete('/api/comments/1')).status).toBe(401)
  })

  it('enforces author-only edit/delete in full Auth Mode', async () => {
    const project = await createProject('Ownership', 'OWN')
    const task = await createTask(project.id, 'Shared task')

    const created = await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: 'Alice only' })
    expect(created.status).toBe(201)

    const otherEdit = await request(app)
      .patch(`/api/comments/${created.body.id}`)
      .set('Cookie', user2Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: 'Tampered' })
    expect(otherEdit.status).toBe(403)

    const otherDelete = await request(app)
      .delete(`/api/comments/${created.body.id}`)
      .set('Cookie', user2Cookie)
      .set('Origin', 'http://localhost:5173')
    expect(otherDelete.status).toBe(403)
  })

  it('supports Agent Key read/post with snapshotted label preserved after revoke/delete, and forbids edit/delete and unauthorized/archived projects', async () => {
    const allowedProj = await createProject('Allowed', 'ALL')
    const deniedProj = await createProject('Denied', 'DEN')
    const allowedTask = await createTask(allowedProj.id, 'Agent task')
    const deniedTask = await createTask(deniedProj.id, 'Secret task')

    const agentKey = await createAgentKey(user1Cookie, {
      label: 'CI Reviewer',
      projectIds: [allowedProj.id],
      expiresInSeconds: 3600,
    })

    // Agent can POST on allowed active project
    const postRes = await request(app)
      .post(`/api/tasks/${allowedTask.id}/comments`)
      .set('Authorization', `Bearer ${agentKey.key}`)
      .send({ bodyMarkdown: 'Tests passed in CI' })
    expect(postRes.status).toBe(201)
    expect(postRes.body).toMatchObject({
      authorUserId: user1Id,
      authorName: 'Alice Operator',
      agentKeyId: agentKey.id,
      agentKeyLabel: 'CI Reviewer',
      bodyMarkdown: 'Tests passed in CI',
    })

    // Agent can GET on allowed project
    const getRes = await request(app)
      .get(`/api/tasks/${allowedTask.id}/comments`)
      .set('Authorization', `Bearer ${agentKey.key}`)
    expect(getRes.status).toBe(200)
    expect(getRes.body).toHaveLength(1)

    // Agent forbidden from PATCH / DELETE
    expect(
      (
        await request(app)
          .patch(`/api/comments/${postRes.body.id}`)
          .set('Authorization', `Bearer ${agentKey.key}`)
          .send({ bodyMarkdown: 'Rewrite' })
      ).status,
    ).toBe(403)

    expect(
      (
        await request(app)
          .delete(`/api/comments/${postRes.body.id}`)
          .set('Authorization', `Bearer ${agentKey.key}`)
      ).status,
    ).toBe(403)

    // Agent forbidden from disallowed project
    expect(
      (
        await request(app)
          .get(`/api/tasks/${deniedTask.id}/comments`)
          .set('Authorization', `Bearer ${agentKey.key}`)
      ).status,
    ).toBe(403)
    expect(
      (
        await request(app)
          .post(`/api/tasks/${deniedTask.id}/comments`)
          .set('Authorization', `Bearer ${agentKey.key}`)
          .send({ bodyMarkdown: 'Sneaky' })
      ).status,
    ).toBe(403)

    // Revoke and delete agent key — label stays snapshotted
    await request(app)
      .delete(`/api/agent-keys/${agentKey.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
    db.prepare('DELETE FROM agent_keys WHERE id = ?').run(agentKey.id)

    const afterDeleteKey = await request(app)
      .get(`/api/tasks/${allowedTask.id}/comments`)
      .set('Cookie', user1Cookie)
    expect(afterDeleteKey.status).toBe(200)
    expect(afterDeleteKey.body[0].agentKeyId).toBeNull()
    expect(afterDeleteKey.body[0].agentKeyLabel).toBe('CI Reviewer')

    // Archive project blocks agent GET and POST with 403
    await request(app)
      .patch(`/api/projects/${allowedProj.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })

    const anotherKey = await createAgentKey(user1Cookie, {
      label: 'Global Bot',
      expiresInSeconds: 3600,
    })
    expect(
      (
        await request(app)
          .get(`/api/tasks/${allowedTask.id}/comments`)
          .set('Authorization', `Bearer ${anotherKey.key}`)
      ).status,
    ).toBe(403)
    expect(
      (
        await request(app)
          .post(`/api/tasks/${allowedTask.id}/comments`)
          .set('Authorization', `Bearer ${anotherKey.key}`)
          .send({ bodyMarkdown: 'Blocked on archived project' })
      ).status,
    ).toBe(403)
  })
})

describe('Task Comments API (password Auth Mode)', () => {
  it('allows the Owner in password mode to edit and delete any comment', async () => {
    const pwApp = await buildApp('password')
    const { config } = await import('../../../config/index.js')
    const { createUser } = await import('../../../platform/index.js')
    const ownerEmail = 'owner@mail.local'
    try {
      await createUser({
        email: ownerEmail,
        password: config.authOwnerPassword!,
        name: 'Owner',
      })
    } catch {
      // Owner already exists in test DB
    }
    const ownerCookie = await signIn(pwApp, ownerEmail, config.authOwnerPassword!)

    const projRes = await request(pwApp)
      .post('/api/projects')
      .set('Cookie', ownerCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Owner Proj', key: 'OPR' })
    const taskRes = await request(pwApp)
      .post(`/api/projects/${projRes.body.id}/tasks`)
      .set('Cookie', ownerCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title: 'Moderate comments' })

    const now = new Date().toISOString()
    const inserted = db
      .prepare(
        `
        INSERT INTO task_comments (
          task_id, author_user_id, author_name, agent_key_id, agent_key_label,
          body_markdown, created_at, updated_at
        ) VALUES (?, 'someone-else', 'Other Author', NULL, 'Old Agent', 'Original', ?, ?)
      `,
      )
      .run(taskRes.body.id, now, now)
    const commentId = Number(inserted.lastInsertRowid)

    const editRes = await request(pwApp)
      .patch(`/api/comments/${commentId}`)
      .set('Cookie', ownerCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: 'Moderated by owner' })
    expect(editRes.status).toBe(200)
    expect(editRes.body.bodyMarkdown).toBe('Moderated by owner')

    const delRes = await request(pwApp)
      .delete(`/api/comments/${commentId}`)
      .set('Cookie', ownerCookie)
      .set('Origin', 'http://localhost:5173')
    expect(delRes.status).toBe(204)
  })
})
