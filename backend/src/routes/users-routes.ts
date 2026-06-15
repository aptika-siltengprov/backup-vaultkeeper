import { Router } from 'express'
import { listUsersHandler } from '../controllers/users-controller.js'
import { requireAuth } from '../services/auth-service.js'

const router = Router()

router.get('/', requireAuth, listUsersHandler)

export { router as usersRouter }
