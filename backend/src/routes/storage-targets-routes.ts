import { Router } from 'express'
import { requireAuth } from '../services/auth-service.js'
import {
  getStorageTargetById,
  listStorageTargets,
  createStorageTarget,
  updateStorageTarget,
  deleteStorageTarget,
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
    const target = createStorageTarget(req.body as Record<string, unknown>)
    res.status(201).json(target)
  }),
)

router.put(
  '/:id',
  wrap((req, res) => {
    const id = Number(req.params.id)
    const target = updateStorageTarget(id, req.body as Record<string, unknown>)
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
  wrap(async (req, res) => {
    const id = Number(req.params.id)
    const result = await testStorageTargetConnection(id)
    res.status(200).json(result)
  }),
)

export { router as storageTargetsRouter }
