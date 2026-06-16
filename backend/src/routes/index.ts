import { Router } from 'express'
import { healthRouter } from './health-routes.js'
import { authRouter } from './auth-routes.js'
import { usersRouter } from './users-routes.js'
import { appsRouter } from './apps-routes.js'

const router = Router()

router.use('/health', healthRouter)
router.use('/auth', authRouter)
router.use('/users', usersRouter)
router.use('/apps', appsRouter)

export { router as apiRouter }
