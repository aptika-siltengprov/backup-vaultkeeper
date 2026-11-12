import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../db.js'
import {
  setupAuthenticatedTaskApp,
  clearTaskManagerTables,
} from '../test-utils/task-manager-helpers.js'

describe('Tasks, Subtasks & Reorder API Endpoints', () => {
  let app: Express
  let sessionCookie: string
  let activeProjectId: number
  let archivedProjectId: number

  beforeAll(async () => {
    ;({ app, sessionCookie } = await setupAuthenticatedTaskApp('tasks'))
  })

  beforeEach(() => {
    clearTaskManagerTables()
    db.prepare('DELETE FROM task_labels').run()

    const now = new Date().toISOString()
    const p1 = db
      .prepare(
        `
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES ('Active App', 'APP', '📦', '', 0, NULL, ?, ?)
    `,
      )
      .run(now, now)
    activeProjectId = Number(p1.lastInsertRowid)

    const p2 = db
      .prepare(
        `
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES ('Archived App', 'ARC', '🗄️', '', 0, ?, ?, ?)
    `,
      )
      .run(now, now, now)
    archivedProjectId = Number(p2.lastInsertRowid)
  })

  describe('Auth Guard', () => {
    it('returns 401 when unauthenticated across all task and subtask endpoints', async () => {
      expect((await request(app).get(`/api/projects/${activeProjectId}/tasks`)).status).toBe(401)
      expect(
        (await request(app).post(`/api/projects/${activeProjectId}/tasks`).send({ title: 'Test' }))
          .status,
      ).toBe(401)
      expect(
        (
          await request(app)
            .post(`/api/projects/${activeProjectId}/tasks/reorder`)
            .send({ status: 'todo', taskIds: [] })
        ).status,
      ).toBe(401)
      expect((await request(app).get('/api/tasks/1')).status).toBe(401)
      expect((await request(app).patch('/api/tasks/1').send({ title: 'X' })).status).toBe(401)
      expect((await request(app).delete('/api/tasks/1')).status).toBe(401)
      expect((await request(app).post('/api/tasks/1/subtasks').send({ title: 'S' })).status).toBe(
        401,
      )
      expect((await request(app).patch('/api/subtasks/1').send({ isDone: true })).status).toBe(401)
      expect((await request(app).delete('/api/subtasks/1')).status).toBe(401)
      expect(
        (await request(app).post(`/api/projects/${activeProjectId}/tasks/archive-done`)).status,
      ).toBe(401)
      expect((await request(app).get('/api/tasks/archived')).status).toBe(401)
    })
  })

  describe('POST /api/projects/:projectId/tasks', () => {
    it('creates a task with defaults and monotonic KEY-number', async () => {
      const res1 = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .send({ title: 'First task' })

      expect(res1.status).toBe(201)
      expect(res1.body).toMatchObject({
        projectId: activeProjectId,
        taskNumber: 1,
        taskKey: 'APP-1',
        title: 'First task',
        descriptionMarkdown: '',
        status: 'todo',
        priority: 'none',
        type: 'feature',
        dueDate: null,
        milestoneId: null,
        link: '',
        position: 0,
        archivedAt: null,
        labels: [],
        milestone: null,
        subtaskCounts: { completed: 0, total: 0 },
      })

      const res2 = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .send({ title: 'Second task' })

      expect(res2.status).toBe(201)
      expect(res2.body.taskNumber).toBe(2)
      expect(res2.body.taskKey).toBe('APP-2')
      expect(res2.body.position).toBe(1)
    })

    it('rejects creating a task in an archived project with 400', async () => {
      const res = await request(app)
        .post(`/api/projects/${archivedProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .send({ title: 'Blocked task' })

      expect(res.status).toBe(400)
    })
  })

  describe('GET /api/projects/:projectId/tasks', () => {
    it('returns unarchived tasks by default and archived tasks when archived=true with embedded relations', async () => {
      const now = new Date().toISOString()
      const labelRes = db
        .prepare("INSERT INTO task_labels (name, color, created_at) VALUES ('Bug', 'red', ?)")
        .run(now)
      const labelId = Number(labelRes.lastInsertRowid)

      const msRes = db
        .prepare(
          "INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at) VALUES (?, 'v1.0', '2026-12-01', 'open', ?, ?)",
        )
        .run(activeProjectId, now, now)
      const milestoneId = Number(msRes.lastInsertRowid)

      const activeRes = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .send({
          title: 'Active task',
          milestoneId,
          labelIds: [labelId],
        })
      expect(activeRes.status).toBe(201)
      const activeTaskId = activeRes.body.id

      db.prepare(
        "INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at) VALUES (?, 'Sub 1', 1, 0, ?, ?), (?, 'Sub 2', 0, 1, ?, ?)",
      ).run(activeTaskId, now, now, activeTaskId, now, now)

      const archivedTaskRes = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .send({ title: 'Archived task' })
      db.prepare('UPDATE tasks SET archived_at = ? WHERE id = ?').run(now, archivedTaskRes.body.id)

      const listActive = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)

      expect(listActive.status).toBe(200)
      expect(listActive.body).toHaveLength(1)
      expect(listActive.body[0]).toMatchObject({
        id: activeTaskId,
        taskKey: 'APP-1',
        title: 'Active task',
        labels: [{ id: labelId, name: 'Bug', color: 'red' }],
        milestone: { id: milestoneId, name: 'v1.0', state: 'open', targetDate: '2026-12-01' },
        subtaskCounts: { completed: 1, total: 2 },
      })

      const listArchived = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks?archived=true`)
        .set('Cookie', sessionCookie)

      expect(listArchived.status).toBe(200)
      expect(listArchived.body).toHaveLength(1)
      expect(listArchived.body[0].taskKey).toBe('APP-2')
    })
  })

  describe('GET /api/tasks/:taskIdOrKey', () => {
    it('resolves by numeric ID and KEY-number with subtasks and project summary', async () => {
      const createRes = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .send({ title: 'Lookup task' })
      const taskId = createRes.body.id

      const now = new Date().toISOString()
      db.prepare(
        "INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at) VALUES (?, 'Second', 0, 1, ?, ?), (?, 'First', 1, 0, ?, ?)",
      ).run(taskId, now, now, taskId, now, now)

      const byId = await request(app).get(`/api/tasks/${taskId}`).set('Cookie', sessionCookie)
      expect(byId.status).toBe(200)
      expect(byId.body.taskKey).toBe('APP-1')
      expect(byId.body.project).toMatchObject({
        id: activeProjectId,
        name: 'Active App',
        key: 'APP',
        emoji: '📦',
        archivedAt: null,
      })
      expect((byId.body.subtasks as { title: string }[]).map((s) => s.title)).toEqual([
        'First',
        'Second',
      ])

      const byKey = await request(app).get('/api/tasks/APP-1').set('Cookie', sessionCookie)
      expect(byKey.status).toBe(200)
      expect(byKey.body.id).toBe(taskId)

      const missing = await request(app).get('/api/tasks/APP-999').set('Cookie', sessionCookie)
      expect(missing.status).toBe(404)
    })
  })

  describe('PATCH /api/tasks/:taskId', () => {
    it('updates fields, labels, milestone, and places task at bottom of new status column on status change or unarchive', async () => {
      const now = new Date().toISOString()
      const l1 = Number(
        db
          .prepare("INSERT INTO task_labels (name, color, created_at) VALUES ('API', 'blue', ?)")
          .run(now).lastInsertRowid,
      )
      const l2 = Number(
        db
          .prepare("INSERT INTO task_labels (name, color, created_at) VALUES ('UI', 'green', ?)")
          .run(now).lastInsertRowid,
      )
      const ms = Number(
        db
          .prepare(
            "INSERT INTO milestones (project_id, name, target_date, state, created_at, updated_at) VALUES (?, 'v1', '2026-12-31', 'open', ?, ?)",
          )
          .run(activeProjectId, now, now).lastInsertRowid,
      )

      const t1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Task 1', status: 'in_progress' })
      ).body

      const t2 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Task 2', status: 'todo' })
      ).body

      // Move t2 to in_progress -> placed at bottom (position 1, after t1 at position 0)
      const patchRes = await request(app)
        .patch(`/api/tasks/${t2.id}`)
        .set('Cookie', sessionCookie)
        .send({
          title: 'Task 2 Updated',
          descriptionMarkdown: '# Details',
          status: 'in_progress',
          priority: 'high',
          type: 'bug',
          dueDate: '2026-11-20',
          milestoneId: ms,
          labelIds: [l1, l2],
          link: 'https://example.com/pr/1',
        })

      expect(patchRes.status).toBe(200)
      expect(patchRes.body).toMatchObject({
        id: t2.id,
        title: 'Task 2 Updated',
        descriptionMarkdown: '# Details',
        status: 'in_progress',
        priority: 'high',
        type: 'bug',
        dueDate: '2026-11-20',
        milestoneId: ms,
        link: 'https://example.com/pr/1',
        position: 1,
        archivedAt: null,
      })
      expect(patchRes.body.labels).toHaveLength(2)

      // Archive t1, then create t3 in in_progress, then unarchive t1 -> t1 placed at bottom after t2 and t3
      const archiveRes = await request(app)
        .patch(`/api/tasks/${t1.id}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })
      expect(archiveRes.status).toBe(200)
      expect(archiveRes.body.archivedAt).not.toBeNull()
      expect(archiveRes.body.status).toBe('in_progress')

      const t3 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Task 3', status: 'in_progress' })
      ).body
      expect(t3.position).toBe(2)

      const restoreRes = await request(app)
        .patch(`/api/tasks/${t1.id}`)
        .set('Cookie', sessionCookie)
        .send({ archived: false })
      expect(restoreRes.status).toBe(200)
      expect(restoreRes.body.archivedAt).toBeNull()
      expect(restoreRes.body.status).toBe('in_progress')
      expect(restoreRes.body.position).toBe(3)
    })

    it('rejects updating a task in an archived project with 400 and preserves task archived_at across project archive/restore', async () => {
      const t1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Active task' })
      ).body
      const t2 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Archived task' })
      ).body
      await request(app)
        .patch(`/api/tasks/${t2.id}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      // Archive project
      await request(app)
        .patch(`/api/projects/${activeProjectId}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      const blocked = await request(app)
        .patch(`/api/tasks/${t1.id}`)
        .set('Cookie', sessionCookie)
        .send({ title: 'Should fail' })
      expect(blocked.status).toBe(400)

      // Restore project
      await request(app)
        .patch(`/api/projects/${activeProjectId}`)
        .set('Cookie', sessionCookie)
        .send({ archived: false })

      const activeAfter = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
      expect((activeAfter.body as { id: number }[]).map((t) => t.id)).toEqual([t1.id])

      const archivedAfter = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks?archived=true`)
        .set('Cookie', sessionCookie)
      expect((archivedAfter.body as { id: number }[]).map((t) => t.id)).toEqual([t2.id])
    })
  })

  describe('DELETE /api/tasks/:taskId', () => {
    it('permanently deletes task, cascades subtasks and label assignments, and never reuses task_number', async () => {
      const now = new Date().toISOString()
      const labelId = Number(
        db
          .prepare("INSERT INTO task_labels (name, color, created_at) VALUES ('Temp', 'gray', ?)")
          .run(now).lastInsertRowid,
      )

      const t1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'To delete', labelIds: [labelId] })
      ).body

      db.prepare(
        "INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at) VALUES (?, 'Sub', 0, 0, ?, ?)",
      ).run(t1.id, now, now)

      const delRes = await request(app).delete(`/api/tasks/${t1.id}`).set('Cookie', sessionCookie)
      expect(delRes.status).toBe(204)

      expect(db.prepare('SELECT * FROM tasks WHERE id = ?').get(t1.id)).toBeUndefined()
      expect(db.prepare('SELECT * FROM subtasks WHERE task_id = ?').all(t1.id)).toHaveLength(0)
      expect(
        db.prepare('SELECT * FROM task_label_assignments WHERE task_id = ?').all(t1.id),
      ).toHaveLength(0)

      // Next created task gets APP-2, never APP-1
      const t2 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'After delete' })
      ).body
      expect(t2.taskNumber).toBe(2)
      expect(t2.taskKey).toBe('APP-2')
    })

    it('rejects deleting a task in an archived project with 400', async () => {
      const t1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Task' })
      ).body

      await request(app)
        .patch(`/api/projects/${activeProjectId}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      const delRes = await request(app).delete(`/api/tasks/${t1.id}`).set('Cookie', sessionCookie)
      expect(delRes.status).toBe(400)
    })
  })

  describe('POST /api/projects/:projectId/tasks/reorder', () => {
    it('atomically updates moved task status and re-indexes positions (0, 1, 2, ...) in affected columns', async () => {
      const t1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Todo 1', status: 'todo' })
      ).body
      const t2 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Todo 2', status: 'todo' })
      ).body
      const t3 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'InProgress 1', status: 'in_progress' })
      ).body

      // Move t1 from todo to index 0 of in_progress, leaving [t2] in todo
      const reorderRes = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks/reorder`)
        .set('Cookie', sessionCookie)
        .send({
          status: 'in_progress',
          taskIds: [t1.id, t3.id],
          sourceStatus: 'todo',
          sourceTaskIds: [t2.id],
        })

      expect(reorderRes.status).toBe(200)

      const listRes = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)

      const byId = new Map<number, { status: string; position: number }>(
        (listRes.body as { id: number; status: string; position: number }[]).map((t) => [t.id, t]),
      )
      expect(byId.get(t1.id)).toMatchObject({ status: 'in_progress', position: 0 })
      expect(byId.get(t3.id)).toMatchObject({ status: 'in_progress', position: 1 })
      expect(byId.get(t2.id)).toMatchObject({ status: 'todo', position: 0 })
    })

    it('rejects reorder in an archived project with 400', async () => {
      const res = await request(app)
        .post(`/api/projects/${archivedProjectId}/tasks/reorder`)
        .set('Cookie', sessionCookie)
        .send({ status: 'todo', taskIds: [] })

      expect(res.status).toBe(400)
    })
  })

  describe('Subtasks CRUD', () => {
    it('creates, toggles, renames, and deletes subtasks in position order and updates parent subtaskCounts', async () => {
      const task = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Parent task' })
      ).body

      const s1 = await request(app)
        .post(`/api/tasks/${task.id}/subtasks`)
        .set('Cookie', sessionCookie)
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
        .send({ title: 'Step 2' })
      expect(s2.status).toBe(201)
      expect(s2.body.position).toBe(1)

      // Toggle s1 done and rename
      const patchS1 = await request(app)
        .patch(`/api/subtasks/${s1.body.id}`)
        .set('Cookie', sessionCookie)
        .send({ title: 'Step 1 Done', isDone: true })
      expect(patchS1.status).toBe(200)
      expect(patchS1.body).toMatchObject({
        title: 'Step 1 Done',
        isDone: true,
      })

      // Check subtaskCounts on list and detail
      const detail1 = await request(app)
        .get(`/api/tasks/${task.taskKey}`)
        .set('Cookie', sessionCookie)
      expect(detail1.body.subtaskCounts).toEqual({ completed: 1, total: 2 })
      expect((detail1.body.subtasks as { title: string }[]).map((s) => s.title)).toEqual([
        'Step 1 Done',
        'Step 2',
      ])

      // Delete s1
      const delS1 = await request(app)
        .delete(`/api/subtasks/${s1.body.id}`)
        .set('Cookie', sessionCookie)
      expect(delS1.status).toBe(204)

      const listRes = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
      expect(listRes.body[0].subtaskCounts).toEqual({ completed: 0, total: 1 })
    })

    it('rejects subtask mutations when parent project is archived with 400', async () => {
      const task = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Parent task' })
      ).body
      const sub = (
        await request(app)
          .post(`/api/tasks/${task.id}/subtasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Step 1' })
      ).body

      await request(app)
        .patch(`/api/projects/${activeProjectId}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      expect(
        (
          await request(app)
            .post(`/api/tasks/${task.id}/subtasks`)
            .set('Cookie', sessionCookie)
            .send({ title: 'Blocked' })
        ).status,
      ).toBe(400)

      expect(
        (
          await request(app)
            .patch(`/api/subtasks/${sub.id}`)
            .set('Cookie', sessionCookie)
            .send({ isDone: true })
        ).status,
      ).toBe(400)

      expect(
        (await request(app).delete(`/api/subtasks/${sub.id}`).set('Cookie', sessionCookie)).status,
      ).toBe(400)
    })
  })

  describe('POST /api/projects/:projectId/tasks/archive-done', () => {
    it('archives only unarchived done tasks in the active project and returns count', async () => {
      const done1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Done 1', status: 'done' })
      ).body
      const done2 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Done 2', status: 'done' })
      ).body
      const todo = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Still todo', status: 'todo' })
      ).body

      // Already archived done task should not be counted again
      const preArchivedDone = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Old done', status: 'done' })
      ).body
      await request(app)
        .patch(`/api/tasks/${preArchivedDone.id}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      const res = await request(app)
        .post(`/api/projects/${activeProjectId}/tasks/archive-done`)
        .set('Cookie', sessionCookie)

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ archivedCount: 2 })

      const activeRes = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
      const activeTasks: Array<{ id: number }> = activeRes.body
      expect(activeTasks.map((t) => t.id)).toEqual([todo.id])

      const archivedRes = await request(app)
        .get(`/api/projects/${activeProjectId}/tasks?archived=true`)
        .set('Cookie', sessionCookie)
      const archivedTasks: Array<{ id: number }> = archivedRes.body
      expect(archivedTasks.map((t) => t.id)).toEqual(
        expect.arrayContaining([done1.id, done2.id, preArchivedDone.id]),
      )
    })

    it('rejects archived project with 400 and unknown project with 404', async () => {
      const archivedRes = await request(app)
        .post(`/api/projects/${archivedProjectId}/tasks/archive-done`)
        .set('Cookie', sessionCookie)
      expect(archivedRes.status).toBe(400)

      const missingRes = await request(app)
        .post('/api/projects/9999/tasks/archive-done')
        .set('Cookie', sessionCookie)
      expect(missingRes.status).toBe(404)
    })
  })

  describe('GET /api/tasks/archived', () => {
    it('lists individually archived tasks across projects ordered by archived_at DESC with project metadata and optional projectId filter', async () => {
      const p2Res = await request(app)
        .post('/api/projects')
        .set('Cookie', sessionCookie)
        .send({ name: 'Second App', key: 'SEC', emoji: '🚀' })
      const secondProjectId = p2Res.body.id

      const t1 = (
        await request(app)
          .post(`/api/projects/${activeProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'First archived' })
      ).body
      const t2 = (
        await request(app)
          .post(`/api/projects/${secondProjectId}/tasks`)
          .set('Cookie', sessionCookie)
          .send({ title: 'Second archived' })
      ).body
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .send({ title: 'Not archived' })

      await request(app)
        .patch(`/api/tasks/${t1.id}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })
      await request(app)
        .patch(`/api/tasks/${t2.id}`)
        .set('Cookie', sessionCookie)
        .send({ archived: true })

      // Deterministic ordering by archived_at DESC
      db.prepare('UPDATE tasks SET archived_at = ? WHERE id = ?').run(
        '2026-11-01T10:00:00.000Z',
        t1.id,
      )
      db.prepare('UPDATE tasks SET archived_at = ? WHERE id = ?').run(
        '2026-11-02T10:00:00.000Z',
        t2.id,
      )

      const allRes = await request(app).get('/api/tasks/archived').set('Cookie', sessionCookie)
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
      expect(filteredRes.status).toBe(200)
      expect(filteredRes.body).toHaveLength(1)
      expect(filteredRes.body[0].id).toBe(t1.id)

      const badFilterRes = await request(app)
        .get('/api/tasks/archived?projectId=abc')
        .set('Cookie', sessionCookie)
      expect(badFilterRes.status).toBe(400)
    })
  })
})
