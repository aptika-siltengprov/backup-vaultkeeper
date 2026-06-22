import { Router } from 'express'
import { requireAuth, requireAppKey } from '../services/auth-service.js'
import {
  getStorageTargetById,
  listStorageTargets,
  createStorageTarget,
  updateStorageTarget,
  deleteStorageTarget,
  testStorageTargetConnection,
  getStorageTargetWithSecrets,
} from '../services/storage-targets-service.js'
import { getJobById, updateStatus } from '../services/backup-jobs-service.js'
import { AppError } from '../utils/app-error.js'
import { wrap } from '../utils/wrap.js'
import { logger } from '../utils/logger.js'

const router = Router()

router.get(
  '/:id/credentials',
  requireAppKey,
  wrap((req, res) => {
    const id = Number(req.params.id)

    const jobId = req.query.job_id
    if (typeof jobId === 'string' && jobId.trim() !== '') {
      const job = getJobById(jobId)
      if (!job) {
        throw new AppError('Referenced backup job not found', 404)
      }
      if (job.app_id !== req.appId) {
        throw new AppError('Forbidden', 403)
      }
      if (job.storage_target_id !== id) {
        throw new AppError('Job does not reference this storage target', 400)
      }
      if (job.status === 'triggered') {
        updateStatus(job.id, 'in_progress', {
          started_at: new Date().toISOString(),
        })
      }
    }

    const target = getStorageTargetWithSecrets(id)

    logger.info('Credential fetch', {
      appId: req.appId,
      targetId: id,
      jobId: typeof jobId === 'string' ? jobId : null,
    })

    res.status(200).json(target)
  }),
)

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
