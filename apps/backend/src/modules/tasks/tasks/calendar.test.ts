import request from 'supertest'
import type { Express } from 'express'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  clearTaskManagerTables,
  setupAuthenticatedTaskApp,
} from '../../../test-utils/task-manager-helpers.js'
import { createMilestone } from '../milestones/milestones.store.js'
import { createProject, updateProject } from '../projects/projects.store.js'
import { createTask, updateTask } from './tasks.store.js'

describe('GET /api/tasks/calendar', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    const setup = await setupAuthenticatedTaskApp('calendar')
    app = setup.app
    sessionCookie = setup.sessionCookie
  })

  beforeEach(() => {
    clearTaskManagerTables()
  })

  it('requires authentication', async () => {
    const res = await request(app).get('/api/tasks/calendar?from=2026-11-01&to=2026-11-30')
    expect(res.status).toBe(401)
  })

  it('returns tasks and milestones within the inclusive date range from active projects', async () => {
    const activeProject = createProject({ name: 'Alpha', key: 'ALP', emoji: '🚀' })
    const archivedProject = createProject({ name: 'Old', key: 'OLD', emoji: '📦' })

    const inRangeTask = createTask(activeProject.id, {
      title: 'In range task',
      dueDate: '2026-11-15',
      priority: 'high',
      status: 'todo',
    })
    createTask(activeProject.id, {
      title: 'Before range',
      dueDate: '2026-10-31',
    })
    createTask(activeProject.id, {
      title: 'After range',
      dueDate: '2026-12-01',
    })
    createTask(activeProject.id, {
      title: 'No due date',
      dueDate: null,
    })

    const archivedTask = createTask(activeProject.id, {
      title: 'Archived task',
      dueDate: '2026-11-16',
    })
    updateTask(archivedTask.id, { archived: true })

    createTask(archivedProject.id, {
      title: 'Task in archived project',
      dueDate: '2026-11-16',
    })
    createMilestone(archivedProject.id, {
      name: 'Archived project milestone',
      targetDate: '2026-11-20',
    })
    updateProject(archivedProject.id, { archived: true })

    const milestone = createMilestone(activeProject.id, {
      name: 'v1.0 Release',
      targetDate: '2026-11-20',
    })
    createMilestone(activeProject.id, {
      name: 'Out of range milestone',
      targetDate: '2026-12-05',
    })

    const res = await request(app)
      .get('/api/tasks/calendar?from=2026-11-01&to=2026-11-30')
      .set('Cookie', sessionCookie)

    expect(res.status).toBe(200)
    expect(res.body.tasks).toHaveLength(1)
    expect(res.body.tasks[0]).toMatchObject({
      id: inRangeTask.id,
      title: 'In range task',
      dueDate: '2026-11-15',
      project: {
        id: activeProject.id,
        key: 'ALP',
        emoji: '🚀',
      },
    })

    expect(res.body.milestones).toHaveLength(1)
    expect(res.body.milestones[0]).toMatchObject({
      id: milestone.id,
      name: 'v1.0 Release',
      targetDate: '2026-11-20',
      project: {
        id: activeProject.id,
        key: 'ALP',
        emoji: '🚀',
      },
    })
  })

  it('excludes done tasks by default and includes them when includeDone=true', async () => {
    const project = createProject({ name: 'Beta', key: 'BET', emoji: '🧪' })
    createTask(project.id, {
      title: 'Open task',
      dueDate: '2026-11-10',
      status: 'in_progress',
    })
    const doneTask = createTask(project.id, {
      title: 'Done task',
      dueDate: '2026-11-11',
      status: 'done',
    })

    const defaultRes = await request(app)
      .get('/api/tasks/calendar?from=2026-11-01&to=2026-11-30')
      .set('Cookie', sessionCookie)

    expect(defaultRes.status).toBe(200)
    const defaultBody = defaultRes.body as { tasks: { title: string }[] }
    expect(defaultBody.tasks.map((t) => t.title)).toEqual(['Open task'])

    const includeDoneRes = await request(app)
      .get('/api/tasks/calendar?from=2026-11-01&to=2026-11-30&includeDone=true')
      .set('Cookie', sessionCookie)

    expect(includeDoneRes.status).toBe(200)
    const includeDoneBody = includeDoneRes.body as { tasks: { id: number }[] }
    expect(includeDoneBody.tasks).toHaveLength(2)
    expect(includeDoneBody.tasks.some((t) => t.id === doneTask.id)).toBe(true)
  })

  it('filters tasks and milestones by projectId when provided', async () => {
    const p1 = createProject({ name: 'One', key: 'ONE', emoji: '1️⃣' })
    const p2 = createProject({ name: 'Two', key: 'TWO', emoji: '2️⃣' })

    createTask(p1.id, { title: 'P1 Task', dueDate: '2026-11-10' })
    createTask(p2.id, { title: 'P2 Task', dueDate: '2026-11-10' })
    createMilestone(p1.id, { name: 'P1 Milestone', targetDate: '2026-11-12' })
    createMilestone(p2.id, { name: 'P2 Milestone', targetDate: '2026-11-12' })

    const res = await request(app)
      .get(`/api/tasks/calendar?from=2026-11-01&to=2026-11-30&projectId=${p1.id}`)
      .set('Cookie', sessionCookie)

    expect(res.status).toBe(200)
    const body = res.body as { tasks: { title: string }[]; milestones: { name: string }[] }
    expect(body.tasks.map((t) => t.title)).toEqual(['P1 Task'])
    expect(body.milestones.map((m) => m.name)).toEqual(['P1 Milestone'])
  })

  it('rejects invalid query parameters', async () => {
    const missingFrom = await request(app)
      .get('/api/tasks/calendar?to=2026-11-30')
      .set('Cookie', sessionCookie)
    expect(missingFrom.status).toBe(400)

    const badFormat = await request(app)
      .get('/api/tasks/calendar?from=2026-13-01&to=2026-11-30')
      .set('Cookie', sessionCookie)
    expect(badFormat.status).toBe(400)

    const invertedRange = await request(app)
      .get('/api/tasks/calendar?from=2026-11-30&to=2026-11-01')
      .set('Cookie', sessionCookie)
    expect(invertedRange.status).toBe(400)

    const badProjectId = await request(app)
      .get('/api/tasks/calendar?from=2026-11-01&to=2026-11-30&projectId=abc')
      .set('Cookie', sessionCookie)
    expect(badProjectId.status).toBe(400)
  })
})
