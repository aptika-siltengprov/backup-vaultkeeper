import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { buildApp } from '../test-utils/build-app.js'
import { db } from '../db.js'
import { createUser } from '../platform/index.js'

describe('Tasks Subtasks & Archive API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let activeProjectId: number
  let archivedProjectId: number

  beforeAll(async () => {
    app = (await buildApp('full')) as unknown as Express

    const testEmail = `subtasks-test-${Date.now()}@mail.local`
    await createUser({
      email: testEmail,
      password: 'password123',
      name: 'Subtasks Test User',
    })

    const signInRes = await request(app)
      .post('/api/auth/ba/sign-in/email')
      .send({ email: testEmail, password: 'password123' })

    const cookies = signInRes.headers['set-cookie']
    sessionCookie = Array.isArray(cookies) ? cookies.join('; ') : (cookies as string)
  })

  beforeEach(async () => {
    db.prepare('DELETE FROM subtasks').run()
    db.prepare('DELETE FROM task_label_assignments').run()
    db.prepare('DELETE FROM tasks').run()
    db.prepare('DELETE FROM task_labels').run()
    db.prepare('DELETE FROM milestones').run()
    db.prepare('DELETE FROM projects').run()

    const pActive = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Active App', key: 'APP', emoji: '📦' })
    activeProjectId = pActive.body.id

    const pArchived = await request(app)
      .post('/api/projects')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Archived App', key: 'ARC', emoji: '🗄️' })
    archivedProjectId = pArchived.body.id

    await request(app)
      .patch(`/api/projects/${archivedProjectId}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })
  })

  describe('Subtasks CRUD', () => {
    it('creates, toggles, renames, and deletes subtasks in position order and updates parent subtaskCounts', async () => {
      const task = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Parent task' })
      ).body

      const s1 = await request(app)
        .post(`/api/tasks/${task.id}/subtasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Step 1' })
      expect(s1.status).toBe(201)
      expect(s1.body).toMatchObject({
        taskId: task.id,
        title: 'Step 1',
        isDone: false,
        position: 0,
      })

      const s2 = await request(app)
        .post(`/api/tasks/${task.id}/subtasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Step 2' })
      expect(s2.status).toBe(201)
      expect(s2.body.position).toBe(1)

      const patchS1 = await request(app)
        .patch(`/api/subtasks/${s1.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Step 1 Done', isDone: true })
      expect(patchS1.status).toBe(200)
      expect(patchS1.body).toMatchObject({
        title: 'Step 1 Done',
        isDone: true,
      })

      const detail1 = await request(app)
        .get(`/api/tasks/${task.taskKey}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(detail1.body.subtaskCounts).toEqual({ completed: 1, total: 2 })
      expect((detail1.body.subtasks as { title: string }[]).map((s) => s.title)).toEqual([
        'Step 1 Done',
        'Step 2',
      ])

      const delS1 = await request(app)
        .delete(`/api/subtasks/${s1.body.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(delS1.status).toBe(204)

      const listRes = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(listRes.body[0].subtaskCounts).toEqual({ completed: 0, total: 1 })
    })

    it('rejects subtask mutations when parent project is archived with 400', async () => {
      const task = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Parent task' })
      ).body
      const sub = (
        await request(app)
          .post(`/api/tasks/${task.id}/subtasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Step 1' })
      ).body

      await request(app)
        .patch(`/api/projects/${activeProjectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })

      expect(
        (
          await request(app)
            .post(`/api/tasks/${task.id}/subtasks`)
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
            .send({ title: 'Blocked' })
        ).status,
      ).toBe(400)

      expect(
        (
          await request(app)
            .patch(`/api/subtasks/${sub.id}`)
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
            .send({ isDone: true })
        ).status,
      ).toBe(400)

      expect(
        (
          await request(app)
            .delete(`/api/subtasks/${sub.id}`)
            .set('Cookie', sessionCookie)
            .set('Origin', 'http://localhost:5173')
        ).status,
      ).toBe(400)
    })
  })

  describe('POST /api/projects/:projectId/tasks/archive-done', () => {
    it('archives only unarchived done tasks in the active project and returns count', async () => {
      const done1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Done 1', status: 'done' })
      ).body
      const done2 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Done 2', status: 'done' })
      ).body
      const todo = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Still todo', status: 'todo' })
      ).body

      const preArchivedDone = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Old done', status: 'done' })
      ).body
      await request(app)
        .patch(`/api/tasks/${preArchivedDone.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })

      const res = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks/archive-done`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ archivedCount: 2 })

      const activeRes = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      const activeTasks: Array<{ id: number }> = activeRes.body
      expect(activeTasks.map((t) => t.id)).toEqual([todo.id])

      const archivedRes = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks?archived=true`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      const archivedTasks: Array<{ id: number }> = archivedRes.body
      expect(archivedTasks.map((t) => t.id)).toEqual(
        expect.arrayContaining([done1.id, done2.id, preArchivedDone.id]),
      )
    })

    it('rejects archived project with 400 and unknown project with 404', async () => {
      const archivedRes = await request(app)
        .post(`/api/projects/${archivedProjectId}/tasks/archive-done`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(archivedRes.status).toBe(400)

      const missingRes = await request(app)
        .post('/api/projects/9999/tasks/archive-done')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(missingRes.status).toBe(404)
    })
  })

  describe('GET /api/tasks/archived', () => {
    it('lists individually archived tasks across projects ordered by archived_at DESC with project metadata and optional projectId filter', async () => {
      const p2Res = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ name: 'Second App', key: 'SEC', emoji: '🚀' })
      const secondProjectId = p2Res.body.id

      const t1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'First archived' })
      ).body
      const t2 = (
        await request(app)
          .post(`/api/projects/${secondProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .set('Origin', 'http://localhost:5173')
          .send({ title: 'Second archived' })
      ).body
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Not archived' })

      await request(app)
        .patch(`/api/tasks/${t1.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })
      await request(app)
        .patch(`/api/tasks/${t2.id}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ archived: true })

      db.prepare('UPDATE tasks SET archived_at = ? WHERE id = ?').run(
        '2026-11-01T10:00:00.000Z',
        t1.id,
      )
      db.prepare('UPDATE tasks SET archived_at = ? WHERE id = ?').run(
        '2026-11-02T10:00:00.000Z',
        t2.id,
      )

      const allRes = await request(app)
        .get('/api/tasks/archived')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(allRes.status).toBe(200)
      expect(allRes.body).toHaveLength(2)
      expect(allRes.body[0]).toMatchObject({
        id: t2.id,
        taskKey: 'SEC-1',
        project: {
          id: secondProjectId,
          name: 'Second App',
          key: 'SEC',
          emoji: '🚀',
        },
      })
      expect(allRes.body[1]).toMatchObject({
        id: t1.id,
        taskKey: 'APP-1',
        project: {
          id: activeProjectId,
          name: 'Active App',
          key: 'APP',
          emoji: '📦',
        },
      })

      const filteredRes = await request(app)
        .get(`/api/tasks/archived?projectId=${activeProjectId}`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(filteredRes.status).toBe(200)
      expect(filteredRes.body).toHaveLength(1)
      expect(filteredRes.body[0].id).toBe(t1.id)

      const badFilterRes = await request(app)
        .get('/api/tasks/archived?projectId=abc')
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
      expect(badFilterRes.status).toBe(400)
    })
  })
})
