import { Router } from 'express'
import { wrap } from '../../../utils/wrap.js'
import { requireAuth } from '../../../services/auth-service.js'
import { parseOrThrow, parseId } from '../../../utils/validation.js'
import {
  createProjectSchema,
  updateProjectSchema,
  createServiceSchema,
  updateServiceSchema,
} from '../schemas/projects.schemas.js'
import {
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  createService,
  getServiceById,
  updateService,
  deleteService,
} from './uptime-projects.store.js'

export const uptimeProjectsRouter = Router()

// All uptime endpoints require operator session authentication
uptimeProjectsRouter.use(requireAuth)

// Projects CRUD
uptimeProjectsRouter.get(
  '/projects',
  wrap((_req, res) => {
    const projects = listProjects()
    res.json(projects)
  }),
)

uptimeProjectsRouter.post(
  '/projects',
  wrap((req, res) => {
    const input = parseOrThrow(createProjectSchema, req.body)
    const project = createProject(input)
    res.status(201).json(project)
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

uptimeProjectsRouter.put(
  '/projects/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(updateProjectSchema, req.body)
    const project = updateProject(projectId, input)
    res.json(project)
  }),
)

uptimeProjectsRouter.delete(
  '/projects/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    deleteProject(projectId)
    res.json({ message: 'Project deleted successfully' })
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
