import { Router } from 'express'
import { wrap } from '../../utils/wrap.js'
import { AppError } from '../../utils/app-error.js'
import { parseOrThrow, parseId } from '../../utils/validation.js'
import { validateUrlNotSSRF } from '../../platform/index.js'
import { config } from '../../config/index.js'
import { uploadLogo } from '../../middlewares/upload-middleware.js'
import { createProjectSchema, updateProjectSchema } from './projects.schemas.js'
import {
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  listAllProjectTags,
  regenerateProjectTriggerToken,
} from './projects.store.js'
import {
  assertAgentProjectAccess,
  createMilestoneSchema,
  createTaskSchema,
  forbidAgentKey,
  getAgentAllowedProjectIds,
  isAgentRequest,
  listMilestonesForProject,
  createMilestone,
  listTasksForProject,
  createTask,
  reorderTasksSchema,
  reorderTasks,
  archiveDoneTasks,
  requireTasksAuth,
} from '../tasks/index.js'

const router = Router()

// Protect all project routes (supports Agent Key for Tasks-scoped read/task access)
router.use(requireTasksAuth)

router.get(
  '/',
  wrap((req, res) => {
    const includeArchived = !isAgentRequest(req) && req.query.includeArchived === 'true'
    const projects = listProjects(includeArchived)
    const allowedProjectIds = getAgentAllowedProjectIds(req)
    res.json(
      allowedProjectIds ? projects.filter((p) => allowedProjectIds.includes(p.id)) : projects,
    )
  }),
)

router.get(
  '/tags',
  wrap((_req, res) => {
    const tags = listAllProjectTags()
    res.json({ tags })
  }),
)

router.post(
  '/',
  forbidAgentKey,
  uploadLogo,
  wrap(async (req, res) => {
    const input = parseOrThrow(createProjectSchema, req.body)
    await assertValidBackupUrl(input.url)
    const logoPath = req.file ? `/uploads/logos/${req.file.filename}` : undefined
    const project = createProject({ ...input, logoPath })
    res.status(201).json(project)
  }),
)

router.get(
  '/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    assertAgentProjectAccess(req, projectId)
    const project = getProjectById(projectId)
    res.json(project)
  }),
)

async function assertValidBackupUrl(url: string | null | undefined): Promise<void> {
  if (!url) return
  try {
    await validateUrlNotSSRF(url, { enabled: config.ssrfGuardEnabled, label: 'Backup URL' })
  } catch (err) {
    if (err instanceof AppError) throw err
    throw new AppError(err instanceof Error ? err.message : 'Invalid backup URL', 400)
  }
}

const handleUpdateProject = wrap(async (req, res) => {
  const projectId = parseId(req.params.projectId, 'Project ID')
  const input = parseOrThrow(updateProjectSchema, req.body)
  await assertValidBackupUrl(input.url)
  const logoPath = req.file ? `/uploads/logos/${req.file.filename}` : undefined
  const project = updateProject(projectId, { ...input, logoPath })
  res.json(project)
})

router.patch('/:projectId', forbidAgentKey, uploadLogo, handleUpdateProject)
router.put('/:projectId', forbidAgentKey, uploadLogo, handleUpdateProject)

router.post(
  '/:projectId/trigger-token/regenerate',
  forbidAgentKey,
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const result = regenerateProjectTriggerToken(projectId)
    res.json(result)
  }),
)

router.delete(
  '/:projectId',
  forbidAgentKey,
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
    assertAgentProjectAccess(req, projectId)
    const milestones = listMilestonesForProject(projectId)
    res.json(milestones)
  }),
)

router.post(
  '/:projectId/milestones',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    assertAgentProjectAccess(req, projectId)
    const input = parseOrThrow(createMilestoneSchema, req.body)
    const milestone = createMilestone(projectId, input)
    res.status(201).json(milestone)
  }),
)

router.get(
  '/:projectId/tasks',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    assertAgentProjectAccess(req, projectId)
    const archived = req.query.archived === 'true'
    const tasks = listTasksForProject(projectId, archived)
    res.json(tasks)
  }),
)

router.post(
  '/:projectId/tasks',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    assertAgentProjectAccess(req, projectId)
    const input = parseOrThrow(createTaskSchema, req.body)
    const task = createTask(projectId, input)
    res.status(201).json(task)
  }),
)

router.post(
  '/:projectId/tasks/reorder',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    assertAgentProjectAccess(req, projectId)
    const input = parseOrThrow(reorderTasksSchema, req.body)
    const result = reorderTasks(projectId, input)
    res.json(result)
  }),
)

router.post(
  '/:projectId/tasks/archive-done',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    assertAgentProjectAccess(req, projectId)
    const result = archiveDoneTasks(projectId)
    res.json(result)
  }),
)

export const projectsRouter = router
