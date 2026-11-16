import { Router } from 'express'
import { healthRouter, authRouter, usersRouter } from '../platform/index.js'
import {
  appsRouter,
  globalAppKeysRouter,
  backupKeysRouter,
  globalBackupKeysRouter,
  projectTriggerRouter,
  storageTargetsRouter,
  backupJobsRouter,
  backupDashboardRouter,
} from '../modules/backup/index.js'
import { projectsRouter } from '../modules/projects/index.js'
import {
  milestonesRouter,
  tasksRouter,
  subtasksRouter,
  taskLabelsRouter,
  myFocusRouter,
} from '../modules/tasks/index.js'
import { uptimeRouter } from '../modules/uptime/index.js'
const router = Router()

router.use('/health', healthRouter)
router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/apps', appsRouter)
router.use('/app-keys', globalAppKeysRouter)
router.use('/projects/:projectId/backup-keys', backupKeysRouter)
router.use('/projects/:projectId/trigger', projectTriggerRouter)
router.use('/backup-keys', globalBackupKeysRouter)
router.use('/storage-targets', storageTargetsRouter)
router.use('/backup-jobs', backupJobsRouter)
router.use('/dashboard', backupDashboardRouter)
router.use('/projects', projectsRouter)
router.use('/milestones', milestonesRouter)
router.use('/tasks', tasksRouter)
router.use('/subtasks', subtasksRouter)
router.use('/task-labels', taskLabelsRouter)
router.use('/my-focus', myFocusRouter)
router.use('/uptime', uptimeRouter)

export { router as apiRouter }
