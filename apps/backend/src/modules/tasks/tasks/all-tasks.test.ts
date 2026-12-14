import request from 'supertest'
import type { Express } from 'express'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  clearTaskManagerTables,
  setupAuthenticatedTaskApp,
} from '../../../test-utils/task-manager-helpers.js'
import { createMilestone } from '../milestones/milestones.store.js'
import { createProject, updateProject } from '../projects/projects.store.js'
import { createOrFindTaskLabel } from '../task-labels/task-labels.store.js'
import { createSubtask, updateSubtask } from './subtasks.store.js'
import { createTask, updateTask } from './tasks.store.js'

describe('GET /api/tasks', () => {
  let app: Express
  let sessionCookie: string

  beforeAll(async () => {
    const setup = await setupAuthenticatedTaskApp('all-tasks')
    app = setup.app
    sessionCookie = setup.sessionCookie
  })

  beforeEach(() => {
    clearTaskManagerTables()
  })

  it('requires authentication', async () => {
    const res = await request(app).get('/api/tasks')
    expect(res.status).toBe(401)
  })

  it('returns unarchived tasks from active projects including done and undated tasks', async () => {
    const activeProject = createProject({ name: 'Alpha', key: 'ALP', emoji: '🚀' })
    const secondProject = createProject({ name: 'Beta', key: 'BET', emoji: '🧪' })
    const archivedProject = createProject({ name: 'Old', key: 'OLD', emoji: '📦' })

    const { label } = createOrFindTaskLabel({ name: 'Frontend', color: 'blue' })
    const milestone = createMilestone(activeProject.id, {
      name: 'v1.0',
      targetDate: '2026-12-20',
    })

    const doneTask = createTask(activeProject.id, {
      title: 'Completed task',
      status: 'done',
      priority: 'medium',
      dueDate: '2026-12-10',
      milestoneId: milestone.id,
      labelIds: [label.id],
    })
    const subtask1 = createSubtask(doneTask.id, { title: 'Sub 1' })
    createSubtask(doneTask.id, { title: 'Sub 2' })
    updateSubtask(subtask1.id, { isDone: true })

    const undatedTask = createTask(secondProject.id, {
      title: 'Undated task',
      status: 'todo',
      priority: 'high',
      dueDate: null,
    })

    const archivedTask = createTask(activeProject.id, {
      title: 'Archived task',
      dueDate: '2026-12-12',
    })
    updateTask(archivedTask.id, { archived: true })

    createTask(archivedProject.id, {
      title: 'Task in archived project',
      dueDate: '2026-12-14',
    })
    updateProject(archivedProject.id, { archived: true })

    const res = await request(app).get('/api/tasks').set('Cookie', sessionCookie)

    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(2)

    const byId = new Map<number, Record<string, unknown>>(
      (res.body as Array<Record<string, unknown>>).map((t) => [t.id as number, t]),
    )

    expect(byId.get(doneTask.id)).toMatchObject({
      id: doneTask.id,
      taskKey: 'ALP-1',
      title: 'Completed task',
      status: 'done',
      dueDate: '2026-12-10',
      project: {
        id: activeProject.id,
        name: 'Alpha',
        key: 'ALP',
        emoji: '🚀',
        archivedAt: null,
      },
      labels: [{ id: label.id, name: 'Frontend', color: 'blue' }],
      milestone: {
        id: milestone.id,
        name: 'v1.0',
        state: 'open',
        targetDate: '2026-12-20',
      },
      subtaskCounts: { completed: 1, total: 2 },
    })

    expect(byId.get(undatedTask.id)).toMatchObject({
      id: undatedTask.id,
      taskKey: 'BET-1',
      title: 'Undated task',
      status: 'todo',
      dueDate: null,
      project: {
        id: secondProject.id,
        name: 'Beta',
        key: 'BET',
        emoji: '🧪',
        archivedAt: null,
      },
      subtaskCounts: { completed: 0, total: 0 },
    })
  })
})
