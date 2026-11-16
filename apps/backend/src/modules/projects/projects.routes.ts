import { Router } from 'express'
import { wrap } from '../../utils/wrap.js'
import { AppError } from '../../utils/app-error.js'
import { parseOrThrow, parseId } from '../../utils/validation.js'
import { requireAuth, validateUrlNotSSRF } from '../../platform/index.js'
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
  createMilestoneSchema,
  listMilestonesForProject,
  createMilestone,
  createTaskSchema,
  reorderTasksSchema,
  listTasksForProject,
  createTask,
  reorderTasks,
  archiveDoneTasks,
} from '../tasks/index.js'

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

router.get(
  '/tags',
  wrap((_req, res) => {
    const tags = listAllProjectTags()
    res.json({ tags })
  }),
)

router.post(
  '/',
  uploadLogo,
  wrap((req, res) => {
    const input = parseOrThrow(createProjectSchema, req.body)
    const logoPath = req.file ? `/uploads/logos/${req.file.filename}` : undefined
    const project = createProject({ ...input, logoPath })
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

async function assertValidBackupUrl(url: string | null | undefined): Promise<void> {
  if (!url) return
  try {
    await validateUrlNotSSRF(url, { enabled: true, label: 'Backup URL' })
  } catch (err) {
    if (err instanceof AppError) throw err
    throw new AppError(err instanceof Error ? err.message : 'Invalid backup URL', 400)
  }
}

router.patch(
  '/:projectId',
  uploadLogo,
  wrap(async (req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(updateProjectSchema, req.body)
    await assertValidBackupUrl(input.url)
    const logoPath = req.file ? `/uploads/logos/${req.file.filename}` : undefined
    const project = updateProject(projectId, { ...input, logoPath })
    res.json(project)
  }),
)

router.put(
  '/:projectId',
  uploadLogo,
  wrap(async (req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(updateProjectSchema, req.body)
    await assertValidBackupUrl(input.url)
    const logoPath = req.file ? `/uploads/logos/${req.file.filename}` : undefined
    const project = updateProject(projectId, { ...input, logoPath })
    res.json(project)
  }),
)

router.post(
  '/:projectId/trigger-token/regenerate',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const result = regenerateProjectTriggerToken(projectId)
    res.json(result)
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

router.get(
  '/:projectId/tasks',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const archived = req.query.archived === 'true'
    const tasks = listTasksForProject(projectId, archived)
    res.json(tasks)
  }),
)

router.post(
  '/:projectId/tasks',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(createTaskSchema, req.body)
    const task = createTask(projectId, input)
    res.status(201).json(task)
  }),
)

router.post(
  '/:projectId/tasks/reorder',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const input = parseOrThrow(reorderTasksSchema, req.body)
    const result = reorderTasks(projectId, input)
    res.json(result)
  }),
)

router.post(
  '/:projectId/tasks/archive-done',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'Project ID')
    const result = archiveDoneTasks(projectId)
    res.json(result)
  }),
)

export const projectsRouter = router
