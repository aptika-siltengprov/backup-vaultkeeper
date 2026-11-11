import { Router } from 'express'
import { healthRouter } from './health-routes.js'
import { authRouter } from './auth-routes.js'
import { usersRouter } from './users-routes.js'
import { appsRouter } from './apps-routes.js'
import { globalAppKeysRouter } from './app-keys-routes.js'
import { storageTargetsRouter } from './storage-targets-routes.js'
import { backupJobsRouter } from './backup-jobs-routes.js'
import { dashboardRouter } from './dashboard-routes.js'

const router = Router()

router.use('/health', healthRouter)
router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/apps', appsRouter)
router.use('/app-keys', globalAppKeysRouter)
router.use('/storage-targets', storageTargetsRouter)
router.use('/backup-jobs', backupJobsRouter)
router.use('/dashboard', dashboardRouter)

export { router as apiRouter }
