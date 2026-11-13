import { Router } from 'express'
import { requireAuth } from '../../../services/auth-service.js'
import { getDashboardStats } from './backup-dashboard.store.js'
import { wrap } from '../../../utils/wrap.js'

const router = Router()

router.use(requireAuth)

router.get(
  '/',
  wrap((_req, res) => {
    const stats = getDashboardStats()
    res.status(200).json(stats)
  }),
)

export { router as backupDashboardRouter }
