import { Router } from 'express'
import { wrap } from '../utils/wrap.js'
import { requireAuth } from '../services/auth-service.js'
import { getUptimeOverview } from '../services/uptime-overview-service.js'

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
