import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import { listStorageTargets } from '../services/storage-targets-service.js'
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

export { router as storageTargetsRouter }
