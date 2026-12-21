import { Router } from 'express'
import { requireAuth } from '../../platform/index.js'
import { wrap } from '../../utils/wrap.js'
import { parseId, parseOrThrow } from '../../utils/validation.js'
import {
  createDependencyTargetSchema,
  updateDependencyTargetSchema,
} from './dependencies.schemas.js'
import {
  createTarget,
  deleteTarget,
  getTargetById,
  listTargetsByProject,
  updateTarget,
} from './dependency-targets.store.js'
import { getTargetSnapshot } from './dependency-snapshot.store.js'
import { runDependencyScan } from './scanner.service.js'
import { gitCredentialsRouter } from './git-credentials.routes.js'

export const dependenciesRouter = Router()

dependenciesRouter.use(requireAuth)
dependenciesRouter.use('/git-credentials', gitCredentialsRouter)

dependenciesRouter.get(
  '/projects/:projectId/targets',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    res.json(listTargetsByProject(projectId))
  }),
)

dependenciesRouter.post(
  '/projects/:projectId/targets',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(createDependencyTargetSchema, req.body)
    res.status(201).json(createTarget(projectId, input))
  }),
)

dependenciesRouter.get(
  '/targets/:targetId',
  wrap((req, res) => {
    const targetId = parseId(req.params.targetId, 'Dependency Target ID')
    res.json(getTargetById(targetId))
  }),
)

dependenciesRouter.put(
  '/targets/:targetId',
  wrap((req, res) => {
    const targetId = parseId(req.params.targetId, 'Dependency Target ID')
    const input = parseOrThrow(updateDependencyTargetSchema, req.body)
    res.json(updateTarget(targetId, input))
  }),
)

dependenciesRouter.delete(
  '/targets/:targetId',
  wrap((req, res) => {
    const targetId = parseId(req.params.targetId, 'Dependency Target ID')
    deleteTarget(targetId)
    res.json({ message: 'Dependency target deleted successfully' })
  }),
)

dependenciesRouter.post('/targets/:targetId/scan', async (req, res) => {
  const targetId = parseId(req.params.targetId, 'Dependency Target ID')
  const scan = await runDependencyScan(targetId, 'manual')
  res.json(scan)
})

dependenciesRouter.get(
  '/targets/:targetId/snapshot',
  wrap((req, res) => {
    const targetId = parseId(req.params.targetId, 'Dependency Target ID')
    res.json(getTargetSnapshot(targetId))
  }),
)
