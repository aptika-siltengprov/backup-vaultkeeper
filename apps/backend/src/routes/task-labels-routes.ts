import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import { parseId, parseOrThrow } from '../utils/validation.js'
import { createTaskLabelSchema, updateTaskLabelSchema } from '../types/task-labels-schemas.js'
import {
  createOrFindTaskLabel,
  deleteTaskLabel,
  listTaskLabels,
  updateTaskLabel,
} from '../services/task-labels-service.js'
import { wrap } from '../utils/wrap.js'

const router = Router()

router.use(requireAuth)

router.get(
  '/',
  wrap((_req, res) => {
    const labels = listTaskLabels()
    res.json(labels)
  }),
)

router.post(
  '/',
  wrap((req, res) => {
    const input = parseOrThrow(createTaskLabelSchema, req.body)
    const { label, created } = createOrFindTaskLabel(input)
    res.status(created ? 201 : 200).json(label)
  }),
)

router.patch(
  '/:labelId',
  wrap((req, res) => {
    const labelId = parseId(req.params.labelId, 'Task Label ID')
    const input = parseOrThrow(updateTaskLabelSchema, req.body)
    const label = updateTaskLabel(labelId, input)
    res.json(label)
  }),
)

router.delete(
  '/:labelId',
  wrap((req, res) => {
    const labelId = parseId(req.params.labelId, 'Task Label ID')
    deleteTaskLabel(labelId)
    res.status(204).end()
  }),
)

export { router as taskLabelsRouter }
