import { Router } from 'express'
import { wrap } from '../../../utils/wrap.js'
import { requireAuth } from '../../../services/auth-service.js'
import { parseOrThrow, parseId } from '../../../utils/validation.js'
import {
  createMonitorSchema,
  updateMonitorSchema,
  bulkMonitorsSchema,
} from '../schemas/monitors.schemas.js'
import {
  createMonitor,
  getMonitorById,
  listMonitors,
  updateMonitor,
  deleteMonitor,
  pauseMonitor,
  resumeMonitor,
  bulkMonitors,
} from './uptime-monitors.store.js'
import { listUptimeTags } from './uptime-tags.store.js'
import { getMonitorMetrics } from '../metrics/uptime-metrics.store.js'

export const uptimeMonitorsRouter = Router()

// All uptime endpoints require operator session authentication
uptimeMonitorsRouter.use(requireAuth)

// Uptime tags
uptimeMonitorsRouter.get(
  '/tags',
  wrap((_req, res) => {
    const tags = listUptimeTags()
    res.json(tags)
  }),
)

// List monitors with filtering
uptimeMonitorsRouter.get(
  '/monitors',
  wrap((req, res) => {
    const { search, state, projectId, serviceId, environment, tag, type } = req.query

    const monitors = listMonitors({
      search: typeof search === 'string' ? search : undefined,
      state: typeof state === 'string' ? state : undefined,
      projectId: typeof projectId === 'string' ? parseId(projectId, 'Project ID') : undefined,
      serviceId: typeof serviceId === 'string' ? parseId(serviceId, 'Service ID') : undefined,
      environment: typeof environment === 'string' ? environment : undefined,
      tag: typeof tag === 'string' ? tag : undefined,
      type: typeof type === 'string' ? type : undefined,
    })

    res.json(monitors)
  }),
)

// Bulk operations (must be before /monitors/:monitorId)
uptimeMonitorsRouter.post(
  '/monitors/bulk',
  wrap((req, res) => {
    const input = parseOrThrow(bulkMonitorsSchema, req.body)
    const result = bulkMonitors(input)
    res.json(result)
  }),
)

// Create monitor
uptimeMonitorsRouter.post(
  '/monitors',
  wrap((req, res) => {
    const input = parseOrThrow(createMonitorSchema, req.body)
    const monitor = createMonitor(input)
    res.status(201).json(monitor)
  }),
)

// Get monitor metrics
uptimeMonitorsRouter.get(
  '/monitors/:monitorId/metrics',
  wrap((req, res) => {
    const monitorId = parseId(req.params.monitorId, 'Monitor ID')
    const rawWindow = (req.query.rawWindow ?? req.query.raw_window) as string | undefined
    const hourlyWindow = (req.query.hourlyWindow ?? req.query.hourly_window) as string | undefined

    const validRawWindows = ['24h', '7d', '14d'] as const
    const validHourlyWindows = ['30d', '90d', '1y'] as const

    const metrics = getMonitorMetrics(monitorId, {
      rawWindow:
        rawWindow && validRawWindows.includes(rawWindow as (typeof validRawWindows)[number])
          ? (rawWindow as (typeof validRawWindows)[number])
          : undefined,
      hourlyWindow:
        hourlyWindow &&
        validHourlyWindows.includes(hourlyWindow as (typeof validHourlyWindows)[number])
          ? (hourlyWindow as (typeof validHourlyWindows)[number])
          : undefined,
    })
    res.json(metrics)
  }),
)

// Get single monitor
uptimeMonitorsRouter.get(
  '/monitors/:monitorId',
  wrap((req, res) => {
    const monitorId = parseId(req.params.monitorId, 'Monitor ID')
    const monitor = getMonitorById(monitorId)
    res.json(monitor)
  }),
)

// Update monitor
uptimeMonitorsRouter.put(
  '/monitors/:monitorId',
  wrap((req, res) => {
    const monitorId = parseId(req.params.monitorId, 'Monitor ID')
    const input = parseOrThrow(updateMonitorSchema, req.body)
    const monitor = updateMonitor(monitorId, input)
    res.json(monitor)
  }),
)

// Delete monitor
uptimeMonitorsRouter.delete(
  '/monitors/:monitorId',
  wrap((req, res) => {
    const monitorId = parseId(req.params.monitorId, 'Monitor ID')
    deleteMonitor(monitorId)
    res.json({ message: 'Monitor deleted successfully' })
  }),
)

// Pause monitor
uptimeMonitorsRouter.post(
  '/monitors/:monitorId/pause',
  wrap((req, res) => {
    const monitorId = parseId(req.params.monitorId, 'Monitor ID')
    const monitor = pauseMonitor(monitorId)
    res.json(monitor)
  }),
)

// Resume monitor
uptimeMonitorsRouter.post(
  '/monitors/:monitorId/resume',
  wrap((req, res) => {
    const monitorId = parseId(req.params.monitorId, 'Monitor ID')
    const monitor = resumeMonitor(monitorId)
    res.json(monitor)
  }),
)
