import { Router } from 'express'
import {
  assertAgentProjectAccess,
  filterByAgentProjects,
  forbidAgentKey,
  requireTasksAuth,
} from '../agent-keys/agent-key-auth.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'
import { createSubtaskSchema, updateTaskSchema } from './tasks.schemas.js'
import { calendarQuerySchema } from './calendar.schemas.js'
import { getCalendarItems } from './calendar.store.js'
import { deleteTask, getTaskByIdOrKey, updateTask } from './tasks.store.js'
import { createSubtask } from './subtasks.store.js'
import { listArchivedTasks } from './archived-tasks.store.js'
import { listAllActiveTasks } from './all-tasks.store.js'
import { wrap } from '../../../utils/wrap.js'

const router = Router()

router.use(requireTasksAuth)

router.get(
  '/',
  wrap((req, res) => {
    res.json(filterByAgentProjects(req, listAllActiveTasks()))
  }),
)

router.get(
  '/calendar',
  wrap((req, res) => {
    const query = parseOrThrow(calendarQuerySchema, req.query)
    if (query.projectId !== undefined) {
      assertAgentProjectAccess(req, query.projectId)
    }
    const calendar = getCalendarItems(query)
    res.json({
      tasks: filterByAgentProjects(req, calendar.tasks),
      milestones: filterByAgentProjects(req, calendar.milestones),
    })
  }),
)

router.get(
  '/archived',
  wrap((req, res) => {
    const rawProjectId = req.query.projectId
    let projectId: number | undefined
    if (rawProjectId !== undefined && rawProjectId !== '') {
      projectId = parseId(rawProjectId, 'Project ID')
      assertAgentProjectAccess(req, projectId)
    }
    const tasks = listArchivedTasks(projectId)
    res.json(filterByAgentProjects(req, tasks))
  }),
)

router.get(
  '/:taskIdOrKey',
  wrap((req, res) => {
    const task = getTaskByIdOrKey(String(req.params.taskIdOrKey))
    assertAgentProjectAccess(req, task.projectId)
    res.json(task)
  }),
)

router.patch(
  '/:taskId',
  wrap((req, res) => {
    const taskId = parseId(req.params.taskId, 'Task ID')
    const existing = getTaskByIdOrKey(String(taskId))
    assertAgentProjectAccess(req, existing.projectId)
    const input = parseOrThrow(updateTaskSchema, req.body)
    const task = updateTask(taskId, input)
    res.json(task)
  }),
)

router.delete(
  '/:taskId',
  forbidAgentKey,
  wrap((req, res) => {
    const taskId = parseId(req.params.taskId, 'Task ID')
    deleteTask(taskId)
    res.status(204).end()
  }),
)

router.post(
  '/:taskId/subtasks',
  wrap((req, res) => {
    const taskId = parseId(req.params.taskId, 'Task ID')
    const existing = getTaskByIdOrKey(String(taskId))
    assertAgentProjectAccess(req, existing.projectId)
    const input = parseOrThrow(createSubtaskSchema, req.body)
    const subtask = createSubtask(taskId, input)
    res.status(201).json(subtask)
  }),
)

export { router as tasksRouter }
