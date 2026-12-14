import { Router } from 'express'
import { forbidAgentKey, requireTasksAuth } from '../agent-keys/agent-key-auth.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'
import { createTaskLabelSchema, updateTaskLabelSchema } from './task-labels.schemas.js'
import {
  createOrFindTaskLabel,
  deleteTaskLabel,
  listTaskLabels,
  updateTaskLabel,
} from './task-labels.store.js'
import { wrap } from '../../../utils/wrap.js'

const router = Router()

router.use(requireTasksAuth)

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
  forbidAgentKey,
  wrap((req, res) => {
    const labelId = parseId(req.params.labelId, 'Task Label ID')
    deleteTaskLabel(labelId)
    res.status(204).end()
  }),
)

export { router as taskLabelsRouter }
