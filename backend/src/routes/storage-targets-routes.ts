import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import {
  listStorageTargets,
  createStorageTarget,
  validateStorageTargetInput,
} from '../services/storage-targets-service.js'
import { wrap } from '../utils/wrap.js'

const router = Router()

router.use(requireAuth)

router.get(
  '/',
  wrap((_req, res) => {
    const targets = listStorageTargets()
    res.status(200).json(targets)
  }),
)

router.post(
  '/',
  wrap((req, res) => {
    const data = validateStorageTargetInput(req.body as Record<string, unknown>)
    const target = createStorageTarget(data)
    res.status(201).json(target)
  }),
)

export { router as storageTargetsRouter }
