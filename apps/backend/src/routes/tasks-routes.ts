import { Router } from 'express'
import { AppError } from '../utils/app-error.js'
import { requireAuth } from '../services/auth-service.js'
import { parseId, parseOrThrow } from '../utils/validation.js'
import { createSubtaskSchema, updateTaskSchema } from '../types/tasks-schemas.js'
import {
  createSubtask,
  deleteTask,
  getTaskByIdOrKey,
  listArchivedTasks,
  updateTask,
} from '../services/tasks-service.js'
import { wrap } from '../utils/wrap.js'

const router = Router()

router.use(requireAuth)

router.get(
  '/archived',
  wrap((req, res) => {
    const rawProjectId = req.query.projectId
    let projectId: number | undefined
    if (rawProjectId !== undefined && rawProjectId !== '') {
      if (typeof rawProjectId !== 'string') {
        throw new AppError('Invalid Project ID', 400)
      }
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
