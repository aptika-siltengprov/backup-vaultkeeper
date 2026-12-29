import { Router } from 'express'
import { forbidAgentKey, requireTasksAuth } from '../agent-keys/agent-key-auth.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'
import { updateTaskCommentSchema } from './comments.schemas.js'
import { deleteTaskComment, updateTaskComment } from './comments.store.js'

const router = Router()

router.use(requireTasksAuth)

router.patch(
  '/:commentId',
  forbidAgentKey,
  wrap((req, res) => {
    const commentId = parseId(req.params.commentId, 'Comment ID')
    const input = parseOrThrow(updateTaskCommentSchema, req.body)
    const user = res.locals.user as { id: string }
    const comment = updateTaskComment(commentId, input, user.id)
    res.json(comment)
  }),
)

router.delete(
  '/:commentId',
  forbidAgentKey,
  wrap((req, res) => {
    const commentId = parseId(req.params.commentId, 'Comment ID')
    const user = res.locals.user as { id: string }
    deleteTaskComment(commentId, user.id)
    res.status(204).end()
  }),
)

export { router as commentsRouter }
