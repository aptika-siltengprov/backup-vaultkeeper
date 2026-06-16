import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import { uploadLogo } from '../middlewares/upload-middleware.js'
import {
  listApps,
  getAppById,
  createApp,
  updateApp,
  deleteApp,
  listAllTags,
  validateAppInput,
} from '../services/apps-service.js'
import { AppError } from '../utils/app-error.js'

const router = Router()

router.use(requireAuth)

router.get('/', (_req, res, next) => {
  try {
    const apps = listApps()
    res.status(200).json(apps)
  } catch (error) {
    next(error)
  }
})

router.post('/', uploadLogo, (req, res, next) => {
  try {
    const { data } = validateAppInput(req.body as Record<string, unknown>)
    const app = createApp(data, req.file)
    res.status(201).json(app)
  } catch (error) {
    next(error)
  }
})

router.get('/tags', (_req, res, next) => {
  try {
    const tags = listAllTags()
    res.status(200).json(tags)
  } catch (error) {
    next(error)
  }
})

router.get('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const app = getAppById(id)
    if (!app) {
      throw new AppError('App not found', 404)
    }

    res.status(200).json(app)
  } catch (error) {
    next(error)
  }
})

router.put('/:id', uploadLogo, (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const { data, clearLogo } = validateAppInput(req.body as Record<string, unknown>)
    const app = updateApp(id, data, req.file, clearLogo)
    res.status(200).json(app)
  } catch (error) {
    next(error)
  }
})

router.delete('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const existing = getAppById(id)
    if (!existing) {
      throw new AppError('App not found', 404)
    }

    deleteApp(id)
    res.status(204).end()
  } catch (error) {
    next(error)
  }
})

export { router as appsRouter }
