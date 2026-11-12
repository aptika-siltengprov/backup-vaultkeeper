import { Router } from 'express'
import { wrap } from '../utils/wrap.js'
import { parseOrThrow, parseId } from '../utils/validation.js'
import { requireAuth } from '../services/auth-service.js'
import { createProjectSchema, updateProjectSchema } from '../types/projects-schemas.js'
import { createMilestoneSchema } from '../types/milestones-schemas.js'
import { listMilestonesForProject, createMilestone } from '../services/milestones-service.js'
import {
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
} from '../services/projects-service.js'

const router = Router()

// Protect all project routes
router.use(requireAuth)

router.get(
  '/',
  wrap((req, res) => {
    const includeArchived = req.query.includeArchived === 'true'
    const projects = listProjects(includeArchived)
    res.json(projects)
  }),
)

router.post(
  '/',
  wrap((req, res) => {
    const input = parseOrThrow(createProjectSchema, req.body)
    const project = createProject(input)
    res.status(201).json(project)
  }),
)

router.get(
  '/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const project = getProjectById(projectId)
    res.json(project)
  }),
)

router.patch(
  '/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(updateProjectSchema, req.body)
    const project = updateProject(projectId, input)
    res.json(project)
  }),
)

router.delete(
  '/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    deleteProject(projectId)
    res.status(204).end()
  }),
)
router.get(
  '/:projectId/milestones',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const milestones = listMilestonesForProject(projectId)
    res.json(milestones)
  }),
)

router.post(
  '/:projectId/milestones',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(createMilestoneSchema, req.body)
    const milestone = createMilestone(projectId, input)
    res.status(201).json(milestone)
  }),
)

export { router as projectsRouter }
