import { Router } from 'express'
import { uptimeOverviewRouter } from './metrics/uptime-overview.routes.js'
import { uptimeProjectsRouter } from './projects/uptime-projects.routes.js'
import { uptimeMonitorsRouter } from './monitors/uptime-monitors.routes.js'
import { uptimeIncidentsRouter } from './incidents/uptime-incidents.routes.js'

// Combined domain router for mounting at /api/uptime
const uptimeRouter = Router()
uptimeRouter.use(uptimeOverviewRouter)
uptimeRouter.use(uptimeProjectsRouter)
uptimeRouter.use(uptimeMonitorsRouter)
uptimeRouter.use(uptimeIncidentsRouter)

export {
  uptimeRouter,
  uptimeOverviewRouter,
  uptimeProjectsRouter,
  uptimeMonitorsRouter,
  uptimeIncidentsRouter,
}

// Schemas & Types
export * from './schemas/index.js'

// Projects Domain & Store
export * from './projects/uptime-projects.domain.js'
export * from './projects/uptime-projects.store.js'
export {
  getUptimeSummariesByProjectIds,
  type UptimeProjectSummary,
} from './projects/uptime-summary.store.js'

// Monitors Domain, Store & Auth
export * from './monitors/uptime-monitors-auth.js'
export * from './monitors/uptime-tags.store.js'
export * from './monitors/uptime-monitors.domain.js'
export * from './monitors/uptime-monitors-bulk.store.js'
export * from './monitors/uptime-monitors-query.store.js'
export * from './monitors/uptime-monitors.store.js'

// Incidents Domain & Store
export * from './incidents/uptime-incidents.domain.js'
export * from './incidents/uptime-auto-incidents.store.js'
export * from './incidents/uptime-incidents.store.js'

// Metrics & Overview
export * from './metrics/uptime-metrics.domain.js'
export * from './metrics/uptime-availability.store.js'
export * from './metrics/uptime-metrics.store.js'
export * from './metrics/uptime-overview.domain.js'
export * from './metrics/uptime-overview.store.js'

// Worker & Scheduler Services
export * from './worker/uptime-assertions.js'
export * from './worker/uptime-retention.service.js'
export * from './worker/uptime-scheduler.service.js'
export * from './worker/uptime-queue.store.js'
export * from './worker/uptime-worker.service.js'

// Probes Engine
export * from './uptime-probes/index.js'

// Seed
export { seedUptimeDomain, seedUptime } from './seed/uptime-seed.js'
