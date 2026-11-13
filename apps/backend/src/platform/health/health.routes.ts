import { Router } from 'express'
import { wrap } from '../../utils/wrap.js'
import { getHealthStatus } from './health-service.js'

const router = Router()

router.get(
  '/',
  wrap((_req, res) => {
    res.json(getHealthStatus())
  }),
)

export { router as healthRouter }
