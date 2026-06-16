import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import { uploadLogo } from '../middlewares/upload-middleware.js'
import {
  listAppsHandler,
  getAppByIdHandler,
  createAppHandler,
  updateAppHandler,
  deleteAppHandler,
  listAllTagsHandler,
} from '../controllers/apps-controller.js'

const router = Router()

// All endpoints in this router require authentication
router.use(requireAuth)

router.get('/', listAppsHandler)
router.post('/', uploadLogo, createAppHandler)
router.get('/tags', listAllTagsHandler)
router.get('/:id', getAppByIdHandler)
router.put('/:id', uploadLogo, updateAppHandler)
router.delete('/:id', deleteAppHandler)

export { router as appsRouter }
