import { Router } from 'express'
import { wrap } from '../utils/wrap.js'
import { listUsers } from '../services/auth-service.js'
import { requireAuth } from '../services/auth-service.js'

const router = Router()

router.get(
  '/',
  requireAuth,
  wrap((_req, res) => {
    res.json(listUsers())
  }),
)

export { router as usersRouter }
