import { Router } from 'express'
import { wrap } from '../utils/wrap.js'
import { getAuthConfig } from '../services/auth-config-service.js'

const router = Router()

router.get(
  '/config',
  wrap((_req, res) => {
    res.json(getAuthConfig())
  }),
)

export { router as authRouter }
