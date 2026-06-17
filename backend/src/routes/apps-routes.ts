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
import { wrap } from '../utils/wrap.js'
import { appKeysRouter } from './app-keys-routes.js'

const router = Router()

router.use(requireAuth)

router.get(
  '/',
  wrap((_req, res) => {
    const apps = listApps()
    res.status(200).json(apps)
  }),
)

router.post(
  '/',
  uploadLogo,
  wrap((req, res) => {
    const { data } = validateAppInput(req.body as Record<string, unknown>)
    const app = createApp(data, req.file)
    res.status(201).json(app)
  }),
)

router.get(
  '/tags',
  wrap((_req, res) => {
    const tags = listAllTags()
    res.status(200).json(tags)
  }),
)

router.get(
  '/:id',
  wrap((req, res) => {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const app = getAppById(id)
    if (!app) {
      throw new AppError('App not found', 404)
    }

    res.status(200).json(app)
  }),
)

router.put(
  '/:id',
  uploadLogo,
  wrap((req, res) => {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const { data, clearLogo } = validateAppInput(req.body as Record<string, unknown>)
    const app = updateApp(id, data, req.file, clearLogo)
    res.status(200).json(app)
  }),
)

router.delete(
  '/:id',
  wrap((req, res) => {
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
  }),
)

router.use('/:appId/keys', appKeysRouter)

export { router as appsRouter }
