import { Router } from 'express'
import { wrap } from '../../../utils/wrap.js'
import { requireAuth } from '../../../services/auth-service.js'
import { getUptimeOverview } from './uptime-overview.store.js'

export const uptimeOverviewRouter = Router()

uptimeOverviewRouter.use(requireAuth)

// GET /api/uptime/overview
uptimeOverviewRouter.get(
  '/overview',
  wrap((_req, res) => {
    const overview = getUptimeOverview()
    res.json(overview)
  }),
)
