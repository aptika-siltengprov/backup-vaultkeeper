import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import { getDashboardStats } from '../services/dashboard-service.js'
import { wrap } from '../utils/wrap.js'

const router = Router()

// All dashboard endpoints require authentication
router.use(requireAuth)

router.get(
  '/',
  wrap((_req, res) => {
    const stats = getDashboardStats()
    res.status(200).json(stats)
  }),
)

export { router as dashboardRouter }
