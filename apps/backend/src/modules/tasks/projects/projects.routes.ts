import { Router } from 'express'
import { wrap } from '../../../utils/wrap.js'
import { parseOrThrow, parseId } from '../../../utils/validation.js'
import { requireAuth } from '../../../services/auth-service.js'
import { createProjectSchema, updateProjectSchema } from './projects.schemas.js'
import {
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
} from './projects.store.js'
import { createMilestoneSchema } from '../milestones/milestones.schemas.js'
import { listMilestonesForProject, createMilestone } from '../milestones/milestones.store.js'
import { createTaskSchema, reorderTasksSchema } from '../tasks/tasks.schemas.js'
import { listTasksForProject, createTask } from '../tasks/tasks.store.js'
import { reorderTasks } from '../tasks/task-reorder.js'
import { archiveDoneTasks } from '../tasks/archived-tasks.store.js'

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

export { router as projectsRouter }
