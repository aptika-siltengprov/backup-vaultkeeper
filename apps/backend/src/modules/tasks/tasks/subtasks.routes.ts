import { Router } from 'express'
import { assertAgentSubtaskAccess, requireTasksAuth } from '../agent-keys/agent-key-auth.js'
import { wrap } from '../../../utils/wrap.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'
import { updateSubtaskSchema } from './tasks.schemas.js'
import { deleteSubtask, updateSubtask } from './subtasks.store.js'

const router = Router()

router.use(requireTasksAuth)

router.patch(
  '/:subtaskId',
  wrap((req, res) => {
    const subtaskId = parseId(req.params.subtaskId, 'Subtask ID')
    assertAgentSubtaskAccess(req, subtaskId)
    const input = parseOrThrow(updateSubtaskSchema, req.body)
    const subtask = updateSubtask(subtaskId, input)
    res.json(subtask)
  }),
)

router.delete(
  '/:subtaskId',
  wrap((req, res) => {
    const subtaskId = parseId(req.params.subtaskId, 'Subtask ID')
    assertAgentSubtaskAccess(req, subtaskId)
    deleteSubtask(subtaskId)
    res.status(204).end()
  }),
)

export { router as subtasksRouter }
