import { Router } from 'express'
import { healthRouter } from './health-routes.js'
import { authRouter } from './auth-routes.js'
import { usersRouter } from './users-routes.js'
import { appsRouter } from './apps-routes.js'
import { globalAppKeysRouter } from './app-keys-routes.js'

const router = Router()

router.use('/health', healthRouter)
router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/apps', appsRouter)
router.use('/app-keys', globalAppKeysRouter)

export { router as apiRouter }
