import { Router } from 'express'
import { requireAuth } from '../../../services/auth-service.js'
import { uploadLogo } from '../../../middlewares/upload-middleware.js'
import { storeLogo } from './logo-store.js'
import { validateAppInput } from './apps.domain.js'
import {
  listApps,
  getAppById,
  createApp,
  updateApp,
  deleteApp,
  listAllTags,
  regenerateTriggerToken,
} from './apps.store.js'
import { AppError } from '../../../utils/app-error.js'
import { parseId } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'
import { appKeysRouter } from '../app-keys/app-keys.routes.js'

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
    const logoPath = req.file ? storeLogo(req.file.filename) : undefined
    const app = createApp(data, logoPath)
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
    const id = parseId(req.params.id, 'app ID')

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
    const id = parseId(req.params.id, 'app ID')

    const { data, clearLogo } = validateAppInput(req.body as Record<string, unknown>)
    const newLogoPath = req.file ? storeLogo(req.file.filename) : clearLogo ? null : undefined
    const app = updateApp(id, data, newLogoPath)
    res.status(200).json(app)
  }),
)

router.delete(
  '/:id',
  wrap((req, res) => {
    const id = parseId(req.params.id, 'app ID')

    const existing = getAppById(id)
    if (!existing) {
      throw new AppError('App not found', 404)
    }

    deleteApp(id)
    res.status(204).end()
  }),
)

router.post(
  '/:id/trigger-token/regenerate',
  wrap((req, res) => {
    const id = parseId(req.params.id, 'app ID')

    const result = regenerateTriggerToken(id)
    res.status(200).json(result)
  }),
)

router.use('/:appId/keys', appKeysRouter)

export { router as appsRouter }
