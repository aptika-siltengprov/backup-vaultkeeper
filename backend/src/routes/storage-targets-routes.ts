import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import {
  getStorageTargetById,
  listStorageTargets,
  createStorageTarget,
  updateStorageTarget,
  deleteStorageTarget,
  validateStorageTargetInput,
  validateStorageTargetUpdateInput,
  testStorageTargetConnection,
} from '../services/storage-targets-service.js'
import { AppError } from '../utils/app-error.js'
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

router.get(
  '/:id',
  wrap((req, res) => {
    const id = Number(req.params.id)
    const target = getStorageTargetById(id)
    if (!target) throw new AppError('Storage target not found', 404)
    res.status(200).json(target)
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

router.put(
  '/:id',
  wrap((req, res) => {
    const id = Number(req.params.id)
    const data = validateStorageTargetUpdateInput(req.body as Record<string, unknown>)
    const target = updateStorageTarget(id, data)
    res.status(200).json(target)
  }),
)

router.delete(
  '/:id',
  wrap((req, res) => {
    const id = Number(req.params.id)
    deleteStorageTarget(id)
    res.status(204).end()
  }),
)

router.post(
  '/:id/test',
  wrap((req, res) => {
    const id = Number(req.params.id)
    const result = testStorageTargetConnection(id)
    res.status(200).json(result)
  }),
)

export { router as storageTargetsRouter }
