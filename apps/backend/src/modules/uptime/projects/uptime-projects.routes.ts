import { Router } from 'express'
import { wrap } from '../../../utils/wrap.js'
import { requireAuth } from '../../../platform/index.js'
import { parseOrThrow, parseId } from '../../../utils/validation.js'
import { createServiceSchema, updateServiceSchema } from '../schemas/projects.schemas.js'
import {
  listProjects,
  getProjectById,
  createService,
  getServiceById,
  updateService,
  deleteService,
} from './uptime-projects.store.js'

export const uptimeProjectsRouter = Router()

// All uptime endpoints require operator session authentication
uptimeProjectsRouter.use(requireAuth)

// Projects (read-only view of active shared projects)
uptimeProjectsRouter.get(
  '/projects',
  wrap((_req, res) => {
    const projects = listProjects()
    res.json(projects)
  }),
)

uptimeProjectsRouter.get(
  '/projects/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const project = getProjectById(projectId)
    res.json(project)
  }),
)

// Services CRUD
uptimeProjectsRouter.post(
  '/projects/:projectId/services',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(createServiceSchema, req.body)
    const service = createService(projectId, input)
    res.status(201).json(service)
  }),
)

uptimeProjectsRouter.get(
  '/services/:serviceId',
  wrap((req, res) => {
    const serviceId = parseId(req.params.serviceId, 'Service ID')
    const service = getServiceById(serviceId)
    res.json(service)
  }),
)

uptimeProjectsRouter.put(
  '/services/:serviceId',
  wrap((req, res) => {
    const serviceId = parseId(req.params.serviceId, 'Service ID')
    const input = parseOrThrow(updateServiceSchema, req.body)
    const service = updateService(serviceId, input)
    res.json(service)
  }),
)

uptimeProjectsRouter.delete(
  '/services/:serviceId',
  wrap((req, res) => {
    const serviceId = parseId(req.params.serviceId, 'Service ID')
    deleteService(serviceId)
    res.json({ message: 'Service deleted successfully' })
  }),
)
