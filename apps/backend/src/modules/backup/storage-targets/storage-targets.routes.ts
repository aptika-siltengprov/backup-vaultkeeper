import { Router } from 'express'
import { requireAuth } from '../../../platform/index.js'
import { requireBackupKey } from '../backup-keys/require-backup-key.js'
import {
  getStorageTargetById,
  listStorageTargets,
  createStorageTarget,
  updateStorageTarget,
  deleteStorageTarget,
  testStorageTargetConnection,
  getStorageTargetWithSecrets,
} from './storage-targets.store.js'
import { markInProgress } from '../jobs/backup-jobs-lifecycle.service.js'
import { AppError } from '../../../utils/app-error.js'
import { ENABLED_STORAGE_TARGET_TYPES } from './storage-targets.domain.js'
import { parseId } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'
import { logger } from '../../../utils/logger.js'

const router = Router()

router.get(
  '/:id/credentials',
  requireBackupKey,
  wrap((req, res) => {
    const id = parseId(req.params.id, 'storage target ID')

    const jobId = req.query.job_id
    if (typeof jobId !== 'string' || jobId.trim() === '') {
      throw new AppError('job_id query parameter is required', 400)
    }

    const target = getStorageTargetWithSecrets(id)
    if (target.status !== 'active') {
      throw new AppError('Storage target is not active', 403)
    }
    if (target.type === 'local') {
      throw new AppError(
        'Credentials endpoint is not supported for local storage targets; use PUT /api/backup-jobs/:id/upload',
        400,
      )
    }
    if (target.type !== 's3') {
      throw new AppError('Credentials endpoint is only supported for s3 storage targets', 400)
    }

    markInProgress(jobId, req.projectId!, id)

    logger.info('Credential fetch', {
      projectId: req.projectId,
      targetId: id,
      jobId: typeof jobId === 'string' ? jobId : null,
    })

    res.status(200).json(target)
  }),
)

router.use(requireAuth)

router.get(
  '/enabled-types',
  wrap((_req, res) => {
    res.status(200).json({ enabledTypes: ENABLED_STORAGE_TARGET_TYPES })
  }),
)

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
    const id = parseId(req.params.id, 'storage target ID')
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
    const id = parseId(req.params.id, 'storage target ID')
    const target = updateStorageTarget(id, req.body as Record<string, unknown>)
    res.status(200).json(target)
  }),
)

router.delete(
  '/:id',
  wrap((req, res) => {
    const id = parseId(req.params.id, 'storage target ID')
    deleteStorageTarget(id)
    res.status(204).end()
  }),
)

router.post(
  '/:id/test',
  wrap(async (req, res) => {
    const id = parseId(req.params.id, 'storage target ID')
    const result = await testStorageTargetConnection(id)
    res.status(200).json(result)
  }),
)

export { router as storageTargetsRouter }
