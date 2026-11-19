import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import request from 'supertest'
import type { Express } from 'express'
import { db } from '../db.js'
import {
  setupAuthenticatedTaskApp,
  clearTaskManagerTables,
} from '../test-utils/task-manager-helpers.js'

describe('My Focus API Endpoint', () => {
  let app: Express
  let sessionCookie: string
  let activeProjectId: number
  let secondProjectId: number
  let archivedProjectId: number

  beforeAll(async () => {
    ;({ app, sessionCookie } = await setupAuthenticatedTaskApp('my-focus'))
  })

  beforeEach(() => {
    clearTaskManagerTables()
    db.prepare('DELETE FROM task_labels').run()

    const now = new Date().toISOString()
    const p1 = db
      .prepare(
        `
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES ('Alpha', 'ALP', '🚀', '', 0, NULL, ?, ?)
    `,
      )
      .run(now, now)
    activeProjectId = Number(p1.lastInsertRowid)

    const p2 = db
      .prepare(
        `
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES ('Beta', 'BET', '📦', '', 0, NULL, ?, ?)
    `,
      )
      .run(now, now)
    secondProjectId = Number(p2.lastInsertRowid)

    const p3 = db
      .prepare(
        `
      INSERT INTO projects (name, key, emoji, overview_markdown, task_seq, archived_at, created_at, updated_at)
      VALUES ('Archived', 'ARC', '🗄️', '', 0, ?, ?, ?)
    `,
      )
      .run(now, now, now)
    archivedProjectId = Number(p3.lastInsertRowid)
  })

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/my-focus')
    expect(res.status).toBe(401)
  })

  it('returns 400 when today query param is invalid', async () => {
    const res = await request(app)
      .get('/api/my-focus?today=2026-02-30')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(res.status).toBe(400)

    const res2 = await request(app)
      .get('/api/my-focus?today=not-a-date')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(res2.status).toBe(400)
  })

  it('partitions into mutually exclusive overdue, inProgress, and dueNext7Days and excludes done/archived', async () => {
    const today = '2026-11-12'

    // Overdue tasks (due_date < today), regardless of non-done status
    const overdueTodo = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Overdue todo', status: 'todo', dueDate: '2026-11-11' })
    ).body
    const overdueInProgress = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Overdue in progress', status: 'in_progress', dueDate: '2026-11-10' })
    ).body

    // In progress / testing (non-overdue: null dueDate, due today, or due > 7 days)
    const inProgNull = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'In progress no due', status: 'in_progress', dueDate: null })
    ).body
    const testingToday = (
      await request(app)
        .post(`/api/projects/${secondProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Testing today', status: 'testing', dueDate: '2026-11-12' })
    ).body
    const inProgFarFuture = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'In progress far future', status: 'in_progress', dueDate: '2026-12-01' })
    ).body

    // Due in next 7 days (backlog/todo with today <= dueDate <= today + 7)
    const dueTodayTodo = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Due today', status: 'todo', dueDate: '2026-11-12' })
    ).body
    const dueDay7Backlog = (
      await request(app)
        .post(`/api/projects/${secondProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Due day 7', status: 'backlog', dueDate: '2026-11-19' })
    ).body

    // Excluded: day 8 backlog/todo, null dueDate backlog/todo, done, archived task, archived project
    await request(app)
      .post(`/api/projects/${activeProjectId}/tasks`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title: 'Due day 8', status: 'todo', dueDate: '2026-11-20' })
    await request(app)
      .post(`/api/projects/${activeProjectId}/tasks`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title: 'No due todo', status: 'todo', dueDate: null })
    await request(app)
      .post(`/api/projects/${activeProjectId}/tasks`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ title: 'Done overdue', status: 'done', dueDate: '2026-11-01' })
    const archivedTask = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Archived overdue', status: 'todo', dueDate: '2026-11-01' })
    ).body
    await request(app)
      .patch(`/api/tasks/${archivedTask.id}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
      .send({ archived: true })

    // Task inside archived project
    const now = new Date().toISOString()
    db.prepare(
      `
      INSERT INTO tasks (
        project_id, task_number, title, description_markdown,
        status, priority, type, due_date, milestone_id, link,
        position, archived_at, created_at, updated_at
      )
      VALUES (?, 1, 'Hidden archived project task', '', 'in_progress', 'high', 'bug', '2026-11-01', NULL, '', 0, NULL, ?, ?)
    `,
    ).run(archivedProjectId, now, now)

    const res = await request(app)
      .get(`/api/my-focus?today=${today}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(res.status).toBe(200)

    const body = res.body as {
      today: string
      overdue: Array<{ id: number; project: Record<string, unknown> }>
      inProgress: Array<{ id: number; project: Record<string, unknown> }>
      dueNext7Days: Array<{ id: number; project: Record<string, unknown> }>
    }
    expect(body.today).toBe(today)
    expect(body.overdue.map((t) => t.id)).toEqual(
      expect.arrayContaining([overdueTodo.id, overdueInProgress.id]),
    )
    expect(body.overdue).toHaveLength(2)

    expect(body.inProgress.map((t) => t.id)).toEqual(
      expect.arrayContaining([inProgNull.id, testingToday.id, inProgFarFuture.id]),
    )
    expect(body.inProgress).toHaveLength(3)

    expect(body.dueNext7Days.map((t) => t.id)).toEqual(
      expect.arrayContaining([dueTodayTodo.id, dueDay7Backlog.id]),
    )
    expect(body.dueNext7Days).toHaveLength(2)

    // Verify parent project metadata included
    const testingItem = body.inProgress.find((t) => t.id === testingToday.id)
    expect(testingItem?.project).toMatchObject({
      id: secondProjectId,
      name: 'Beta',
      key: 'BET',
      emoji: '📦',
    })
  })

  it('sorts each section by priority DESC, due_date ASC NULLS LAST, task_number DESC', async () => {
    const today = '2026-11-12'

    // All in_progress so they land in inProgress section
    // task_number 1: medium, due 2026-11-15
    const t1 = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          title: 'Med later',
          status: 'in_progress',
          priority: 'medium',
          dueDate: '2026-11-15',
        })
    ).body
    // task_number 2: high, null dueDate
    const t2 = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'High null', status: 'in_progress', priority: 'high', dueDate: null })
    ).body
    // task_number 3: high, due 2026-11-14
    const t3 = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'High due', status: 'in_progress', priority: 'high', dueDate: '2026-11-14' })
    ).body
    // task_number 4: medium, due 2026-11-15 (higher task_number than t1 -> before t1)
    const t4 = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({
          title: 'Med same due higher num',
          status: 'in_progress',
          priority: 'medium',
          dueDate: '2026-11-15',
        })
    ).body
    // task_number 5: none, null dueDate
    const t5 = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'None', status: 'in_progress', priority: 'none', dueDate: null })
    ).body
    // task_number 6: low, due 2026-11-13
    const t6 = (
      await request(app)
        .post(`/api/projects/${activeProjectId}/tasks`)
        .set('Cookie', sessionCookie)
        .set('Origin', 'http://localhost:5173')
        .send({ title: 'Low', status: 'testing', priority: 'low', dueDate: '2026-11-13' })
    ).body

    const res = await request(app)
      .get(`/api/my-focus?today=${today}`)
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')

    expect(res.status).toBe(200)
    const sortedBody: { inProgress: Array<{ id: number }> } = res.body
    expect(sortedBody.inProgress.map((t) => t.id)).toEqual([
      t3.id, // high, 2026-11-14
      t2.id, // high, null
      t4.id, // medium, 2026-11-15, task_number 4
      t1.id, // medium, 2026-11-15, task_number 1
      t6.id, // low, 2026-11-13
      t5.id, // none, null
    ])
  })

  it('defaults today to server UTC YYYY-MM-DD when omitted', async () => {
    const res = await request(app)
      .get('/api/my-focus')
      .set('Cookie', sessionCookie)
      .set('Origin', 'http://localhost:5173')
    expect(res.status).toBe(200)
    expect(res.body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(res.body.overdue).toEqual([])
    expect(res.body.inProgress).toEqual([])
    expect(res.body.dueNext7Days).toEqual([])
  })
})
