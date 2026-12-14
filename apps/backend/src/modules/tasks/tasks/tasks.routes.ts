import { Router } from 'express'
import { requireAuth } from '../../../platform/index.js'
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

router.use(requireAuth)

router.get(
  '/',
  wrap((_req, res) => {
    res.json(listAllActiveTasks())
  }),
)

router.get(
  '/calendar',
  wrap((req, res) => {
    const query = parseOrThrow(calendarQuerySchema, req.query)
    res.json(getCalendarItems(query))
  }),
)

router.get(
  '/archived',
  wrap((req, res) => {
    const rawProjectId = req.query.projectId
    let projectId: number | undefined
    if (rawProjectId !== undefined && rawProjectId !== '') {
      projectId = parseId(rawProjectId, 'Project ID')
    }
    const tasks = listArchivedTasks(projectId)
    res.json(tasks)
  }),
)

router.get(
  '/:taskIdOrKey',
  wrap((req, res) => {
    const task = getTaskByIdOrKey(String(req.params.taskIdOrKey))
    res.json(task)
  }),
)

router.patch(
  '/:taskId',
  wrap((req, res) => {
    const taskId = parseId(req.params.taskId, 'Task ID')
    const input = parseOrThrow(updateTaskSchema, req.body)
    const task = updateTask(taskId, input)
    res.json(task)
  }),
)

router.delete(
  '/:taskId',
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
    const input = parseOrThrow(createSubtaskSchema, req.body)
    const subtask = createSubtask(taskId, input)
    res.status(201).json(subtask)
  }),
)

export { router as tasksRouter }
