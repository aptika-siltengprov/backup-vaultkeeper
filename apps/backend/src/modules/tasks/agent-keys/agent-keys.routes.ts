import { Router } from 'express'
import { requireAuth } from '../../../platform/index.js'
import { wrap } from '../../../utils/wrap.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'
import { createAgentKeySchema } from './agent-keys.schemas.js'
import { createAgentKey, listAgentKeysByUser, revokeAgentKey } from './agent-keys.store.js'

const router = Router()

// Agent key management strictly requires a human Better Auth session
router.use(requireAuth)

router.get(
  '/',
  wrap((_req, res) => {
    const user = res.locals.user as { id: string }
    const keys = listAgentKeysByUser(user.id)
    res.json(keys)
  }),
)

router.post(
  '/',
  wrap((req, res) => {
    const user = res.locals.user as { id: string }
    const input = parseOrThrow(createAgentKeySchema, req.body)
    const created = createAgentKey(user.id, input)
    res.status(201).json(created)
  }),
)

router.delete(
  '/:keyId',
  wrap((req, res) => {
    const user = res.locals.user as { id: string }
    const keyId = parseId(req.params.keyId, 'Agent Key ID')
    revokeAgentKey(keyId, user.id)
    res.status(204).end()
  }),
)

export { router as agentKeysRouter }
