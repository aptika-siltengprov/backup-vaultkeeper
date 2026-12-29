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

describe('Task Comments API', () => {
  let app: Express
  let user1Cookie: string
  let user2Cookie: string
  let user1Id: string
  let user2Id: string

  beforeAll(async () => {
    app = await buildApp('full')
    const { createUser } = await import('../../../platform/index.js')

    const ts = Date.now()
    const email1 = `comments-crud-u1-${ts}@mail.local`
    const email2 = `comments-crud-u2-${ts}@mail.local`
    await createUser({ email: email1, password: 'password123', name: 'Alice Operator' })
    await createUser({ email: email2, password: 'password123', name: 'Bob Reviewer' })

    const row1 = db.prepare('SELECT id FROM user WHERE email = ?').get(email1) as { id: string }
    const row2 = db.prepare('SELECT id FROM user WHERE email = ?').get(email2) as { id: string }
    user1Id = row1.id
    user2Id = row2.id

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

  async function createTask(projectId: number, title: string, extra: Record<string, unknown> = {}) {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title, ...extra })
    expect(res.status).toBe(201)
    return res.body as { id: number; taskKey: string; commentCount: number }
  }

  it('creates, lists oldest-first, edits, and deletes comments for human users', async () => {
    const project = await createProject('Comments Project', 'CMT')
    const task = await createTask(project.id, 'Investigate bug')
    expect(task.commentCount).toBe(0)

    const c1 = await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: '  First **note**  ' })
    expect(c1.status).toBe(201)
    expect(c1.body).toMatchObject({
      taskId: task.id,
      authorUserId: user1Id,
      authorName: 'Alice Operator',
      agentKeyId: null,
      agentKeyLabel: null,
      bodyMarkdown: 'First **note**',
    })
    expect(c1.body.createdAt).toBe(c1.body.updatedAt)

    const c2 = await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user2Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: 'Second follow-up' })
    expect(c2.status).toBe(201)
    expect(c2.body.authorUserId).toBe(user2Id)
    expect(c2.body.authorName).toBe('Bob Reviewer')

    const listRes = await request(app)
      .get(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user1Cookie)
    expect(listRes.status).toBe(200)
    const listedComments = listRes.body as Array<{ id: number }>
    expect(listedComments.map((c) => c.id)).toEqual([c1.body.id, c2.body.id])

    // Detail endpoint hydrates comments + commentCount
    const detailRes = await request(app)
      .get(`/api/tasks/${task.taskKey}`)
      .set('Cookie', user1Cookie)
    expect(detailRes.status).toBe(200)
    expect(detailRes.body.commentCount).toBe(2)
    const detailComments = detailRes.body.comments as Array<{ id: number }>
    expect(detailComments.map((c) => c.id)).toEqual([c1.body.id, c2.body.id])

    // List endpoints batch-hydrate commentCount
    const projectTasksRes = await request(app)
      .get(`/api/projects/${project.id}/tasks`)
      .set('Cookie', user1Cookie)
    expect(projectTasksRes.body[0].commentCount).toBe(2)

    const allTasksRes = await request(app).get('/api/tasks').set('Cookie', user1Cookie)
    const allTasks = allTasksRes.body as Array<{ id: number; commentCount: number }>
    expect(allTasks.find((t) => t.id === task.id)?.commentCount).toBe(2)

    // Edit updates body and updatedAt
    await new Promise((r) => setTimeout(r, 10))
    const editRes = await request(app)
      .patch(`/api/comments/${c1.body.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: '  Edited note  ' })
    expect(editRes.status).toBe(200)
    expect(editRes.body.bodyMarkdown).toBe('Edited note')
    expect(editRes.body.updatedAt).not.toBe(editRes.body.createdAt)

    // Delete permanently removes comment
    const delRes = await request(app)
      .delete(`/api/comments/${c1.body.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
    expect(delRes.status).toBe(204)

    const afterList = await request(app)
      .get(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user1Cookie)
    expect(afterList.body).toHaveLength(1)
    expect(afterList.body[0].id).toBe(c2.body.id)
  })

  it('rejects empty, whitespace-only, and oversized bodies with 400', async () => {
    const project = await createProject('Validation', 'VAL')
    const task = await createTask(project.id, 'Validate input')

    for (const badBody of ['', '   \n\t  ', 'x'.repeat(50_001)]) {
      const res = await request(app)
        .post(`/api/tasks/${task.id}/comments`)
        .set('Cookie', user1Cookie)
        .set('Origin', 'http://localhost:5173')
        .send({ bodyMarkdown: badBody })
      expect(res.status).toBe(400)
    }

    const created = await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: 'Valid' })
    expect(created.status).toBe(201)

    const badPatch = await request(app)
      .patch(`/api/comments/${created.body.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: '   ' })
    expect(badPatch.status).toBe(400)
  })

  it('preserves comments on archived tasks, blocks mutations on archived projects, and cascades on permanent task delete', async () => {
    const project = await createProject('Lifecycle', 'LIF')
    const task = await createTask(project.id, 'Archive me', { status: 'in_progress' })

    const commentRes = await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: 'Keep this history' })
    expect(commentRes.status).toBe(201)

    // Archive task — comment survives and shows up in archived task list commentCount
    await request(app)
      .patch(`/api/tasks/${task.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })

    const archivedList = await request(app).get('/api/tasks/archived').set('Cookie', user1Cookie)
    expect(archivedList.body[0].commentCount).toBe(1)

    // Unarchive task, verify My Focus hydrates commentCount too
    await request(app)
      .patch(`/api/tasks/${task.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: false })

    const focusRes = await request(app).get('/api/my-focus').set('Cookie', user1Cookie)
    const inProgress = focusRes.body.inProgress as Array<{ id: number; commentCount: number }>
    const focusTask = inProgress.find((t) => t.id === task.id)
    expect(focusTask?.commentCount).toBe(1)

    // Archive project — readable, mutations blocked
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })

    expect(
      (await request(app).get(`/api/tasks/${task.id}/comments`).set('Cookie', user1Cookie)).status,
    ).toBe(200)
    expect(
      (
        await request(app)
          .post(`/api/tasks/${task.id}/comments`)
          .set('Cookie', user1Cookie)
          .set('Origin', 'http://localhost:5173')
          .send({ bodyMarkdown: 'Blocked' })
      ).status,
    ).toBe(400)
    expect(
      (
        await request(app)
          .patch(`/api/comments/${commentRes.body.id}`)
          .set('Cookie', user1Cookie)
          .set('Origin', 'http://localhost:5173')
          .send({ bodyMarkdown: 'Blocked' })
      ).status,
    ).toBe(400)
    expect(
      (
        await request(app)
          .delete(`/api/comments/${commentRes.body.id}`)
          .set('Cookie', user1Cookie)
          .set('Origin', 'http://localhost:5173')
      ).status,
    ).toBe(400)

    // Restore project & permanently delete task -> cascade deletes comments
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: false })

    const delTaskRes = await request(app)
      .delete(`/api/tasks/${task.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
    expect(delTaskRes.status).toBe(204)

    const remaining = db
      .prepare('SELECT COUNT(*) AS cnt FROM task_comments WHERE task_id = ?')
      .get(task.id) as { cnt: number }
    expect(remaining.cnt).toBe(0)
  })

  it('cascade-deletes task comments when a project is permanently deleted', async () => {
    const project = await createProject('Cascade Project', 'CSC')
    const task = await createTask(project.id, 'Task with comment')

    const commentRes = await request(app)
      .post(`/api/tasks/${task.id}/comments`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ bodyMarkdown: 'Should be deleted with project' })
    expect(commentRes.status).toBe(201)

    // Archive project first, then permanently delete it
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })

    const delProjectRes = await request(app)
      .delete(`/api/projects/${project.id}`)
      .set('Cookie', user1Cookie)
      .set('Origin', 'http://localhost:5173')
    expect(delProjectRes.status).toBe(204)

    const remaining = db
      .prepare('SELECT COUNT(*) AS cnt FROM task_comments WHERE task_id = ?')
      .get(task.id) as { cnt: number }
    expect(remaining.cnt).toBe(0)
  })
})
