import { Router } from 'express'
import { healthRouter } from './health-routes.js'
import { authRouter } from './auth-routes.js'
import { usersRouter } from './users-routes.js'
import { appsRouter } from './apps-routes.js'
import { globalAppKeysRouter } from './app-keys-routes.js'
import { storageTargetsRouter } from './storage-targets-routes.js'
import { backupJobsRouter } from './backup-jobs-routes.js'
import { dashboardRouter } from './dashboard-routes.js'
import { projectsRouter } from './projects-routes.js'
import { milestonesRouter } from './milestones-routes.js'
import { tasksRouter } from './tasks-routes.js'
import { subtasksRouter } from './subtasks-routes.js'
import { taskLabelsRouter } from './task-labels-routes.js'
import { myFocusRouter } from './my-focus-routes.js'
import { uptimeProjectsRouter } from './uptime-projects-routes.js'
import { uptimeMonitorsRouter } from './uptime-monitors-routes.js'
import { uptimeIncidentsRouter } from './uptime-incidents-routes.js'
import { uptimeOverviewRouter } from './uptime-overview-routes.js'

const router = Router()

router.use('/health', healthRouter)
router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/apps', appsRouter)
router.use('/app-keys', globalAppKeysRouter)
router.use('/storage-targets', storageTargetsRouter)
router.use('/backup-jobs', backupJobsRouter)
router.use('/dashboard', dashboardRouter)
router.use('/projects', projectsRouter)
router.use('/milestones', milestonesRouter)
router.use('/tasks', tasksRouter)
router.use('/subtasks', subtasksRouter)
router.use('/task-labels', taskLabelsRouter)
router.use('/my-focus', myFocusRouter)
router.use('/uptime', uptimeOverviewRouter)
router.use('/uptime', uptimeProjectsRouter)
router.use('/uptime', uptimeMonitorsRouter)
router.use('/uptime', uptimeIncidentsRouter)

export { router as apiRouter }
