import { Router } from 'express'
import { requireAuth } from '../../platform/index.js'
import { wrap } from '../../utils/wrap.js'
import { parseId, parseOrThrow } from '../../utils/validation.js'
import {
  createDependencyTargetSchema,
  globalDependenciesQuerySchema,
  updateDependencyTargetSchema,
} from './dependencies.schemas.js'
import {
  assertProjectModifiable,
  createTarget,
  deleteTarget,
  getTargetById,
  listTargetsByProject,
  updateTarget,
} from './dependency-targets.store.js'
import { getTargetSnapshot } from './dependency-snapshot.store.js'
import { listGlobalDependencyTargets } from './dependency-summary.store.js'
import { validateGitRepoUrlNotSSRF } from './git-source-fetcher.js'
import { runDependencyScan } from './scanner.service.js'

export const dependenciesRouter = Router()

dependenciesRouter.use(requireAuth)

dependenciesRouter.get(
  '/overview',
  wrap((req, res) => {
    const query = parseOrThrow(globalDependenciesQuerySchema, req.query)
    res.json(listGlobalDependencyTargets(query))
  }),
)

dependenciesRouter.get(
  '/projects/:projectId/targets',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    res.json(listTargetsByProject(projectId))
  }),
)

dependenciesRouter.post('/projects/:projectId/targets', async (req, res) => {
  const projectId = parseId(req.params.projectId, 'Project ID')
  const input = parseOrThrow(createDependencyTargetSchema, req.body)
  assertProjectModifiable(projectId)
  if (input.source_type === 'git' && input.repo_url) {
    await validateGitRepoUrlNotSSRF(input.repo_url)
  }
  res.status(201).json(createTarget(projectId, input))
})

dependenciesRouter.get(
  '/targets/:targetId',
  wrap((req, res) => {
    const targetId = parseId(req.params.targetId, 'Dependency Target ID')
    res.json(getTargetById(targetId))
  }),
)

dependenciesRouter.put('/targets/:targetId', async (req, res) => {
  const targetId = parseId(req.params.targetId, 'Dependency Target ID')
  const input = parseOrThrow(updateDependencyTargetSchema, req.body)
  const existing = getTargetById(targetId)
  const nextSourceType = input.source_type ?? existing.source_type
  const nextRepoUrl = input.repo_url !== undefined ? input.repo_url : existing.repo_url
  const switchingToGit = existing.source_type !== 'git' && nextSourceType === 'git'
  const repoUrlChanged = input.repo_url !== undefined && input.repo_url !== existing.repo_url
  if (nextSourceType === 'git' && nextRepoUrl && (switchingToGit || repoUrlChanged)) {
    await validateGitRepoUrlNotSSRF(nextRepoUrl)
  }
  res.json(updateTarget(targetId, input))
})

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
