import { Router } from 'express'
import {
  createAppKey,
  listAllKeys,
  listKeysByApp,
  revokeKey,
} from '../services/app-keys-service.js'
import { requireAuth } from '../services/auth-service.js'
import { createAppKeySchema } from '../types/app-keys-schemas.js'
import { parseId, parseOrThrow } from '../utils/validation.js'
import { wrap } from '../utils/wrap.js'

const router = Router({ mergeParams: true })

router.use(requireAuth)

router.post(
  '/',
  wrap((req, res) => {
    const appId = parseId(req.params.appId, 'app ID')
    const { label } = parseOrThrow(createAppKeySchema, req.body)
    const key = createAppKey(appId, label)

    res.status(201).json(key)
  }),
)

router.get(
  '/',
  wrap((req, res) => {
    const appId = parseId(req.params.appId, 'app ID')

    const keys = listKeysByApp(appId)
    res.status(200).json(keys)
  }),
)

router.delete(
  '/:keyId',
  wrap((req, res) => {
    const appId = parseId(req.params.appId, 'app ID')
    const keyId = parseId(req.params.keyId, 'key ID')

    revokeKey(keyId, appId)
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
