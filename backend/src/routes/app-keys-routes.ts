import { Router } from 'express'
import {
  createAppKey,
  listAllKeys,
  listKeysByApp,
  revokeKey,
  verifyKeyBelongsToApp,
} from '../services/app-keys-service.js'
import { requireAuth } from '../services/auth-service.js'
import { createAppKeySchema } from '../types/app-keys-schemas.js'
import { AppError } from '../utils/app-error.js'
import { wrap } from '../utils/wrap.js'

const router = Router({ mergeParams: true })

router.use(requireAuth)

router.post(
  '/',
  wrap((req, res) => {
    const appId = Number(req.params.appId)
    if (isNaN(appId)) {
      throw new AppError('Invalid app ID', 400)
    }

    // Validate request body
    const parseResult = createAppKeySchema.safeParse(req.body)
    if (!parseResult.success) {
      const fieldErrors: Record<string, string[]> = {}
      for (const issue of parseResult.error.issues) {
        const field = issue.path.join('.')
        if (!fieldErrors[field]) {
          fieldErrors[field] = []
        }
        fieldErrors[field].push(issue.message)
      }
      throw new AppError('Validation failed', 400, true, fieldErrors)
    }

    const { label } = parseResult.data
    const key = createAppKey(appId, label)

    res.status(201).json(key)
  }),
)

router.get(
  '/',
  wrap((req, res) => {
    const appId = Number(req.params.appId)
    if (isNaN(appId)) {
      throw new AppError('Invalid app ID', 400)
    }

    const keys = listKeysByApp(appId)
    res.status(200).json(keys)
  }),
)

router.delete(
  '/:keyId',
  wrap((req, res) => {
    const appId = Number(req.params.appId)
    const keyId = Number(req.params.keyId)
    if (isNaN(appId)) {
      throw new AppError('Invalid app ID', 400)
    }
    if (isNaN(keyId)) {
      throw new AppError('Invalid key ID', 400)
    }

    verifyKeyBelongsToApp(keyId, appId)

    revokeKey(keyId)
    res.status(204).end()
  }),
)

export { router as appKeysRouter }

const globalRouter = Router()

globalRouter.use(requireAuth)

globalRouter.get(
  '/',
  wrap((_req, res) => {
    const keys = listAllKeys()
    res.status(200).json(keys)
  }),
)

export { globalRouter as globalAppKeysRouter }
