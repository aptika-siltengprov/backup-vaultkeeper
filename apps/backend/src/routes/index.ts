import { Router } from 'express'
import { healthRouter, authRouter, usersRouter } from '../platform/index.js'
import {
  backupKeysRouter,
  globalBackupKeysRouter,
  projectTriggerRouter,
  storageTargetsRouter,
  backupJobsRouter,
  backupDashboardRouter,
} from '../modules/backup/index.js'
import { projectsRouter } from '../modules/projects/index.js'
import {
  agentKeysRouter,
  commentsRouter,
  milestonesRouter,
  tasksRouter,
  subtasksRouter,
  taskLabelsRouter,
  myFocusRouter,
} from '../modules/tasks/index.js'
import { uptimeRouter } from '../modules/uptime/index.js'
import { dependenciesRouter, gitCredentialsRouter } from '../modules/dependencies/index.js'
import { projectHubRouter } from '../modules/project-hub/index.js'
const router = Router()

router.use('/health', healthRouter)
router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/projects/:projectId/backup-keys', backupKeysRouter)
router.use('/projects/:projectId/trigger', projectTriggerRouter)
router.use('/backup-keys', globalBackupKeysRouter)
router.use('/storage-targets', storageTargetsRouter)
router.use('/backup-jobs', backupJobsRouter)
router.use('/dashboard', backupDashboardRouter)
router.use('/projects', projectsRouter)
router.use('/agent-keys', agentKeysRouter)
router.use('/milestones', milestonesRouter)
router.use('/tasks', tasksRouter)
router.use('/subtasks', subtasksRouter)
router.use('/comments', commentsRouter)
router.use('/task-labels', taskLabelsRouter)
router.use('/my-focus', myFocusRouter)
router.use('/uptime', uptimeRouter)
router.use('/dependencies', dependenciesRouter)
router.use('/git-credentials', gitCredentialsRouter)
router.use('/project-hub', projectHubRouter)

export { router as apiRouter }
