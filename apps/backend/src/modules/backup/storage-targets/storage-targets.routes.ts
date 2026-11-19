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
} from './storage-targets.store.js'
import { AppError } from '../../../utils/app-error.js'
import { ENABLED_STORAGE_TARGET_TYPES } from './storage-targets.domain.js'
import { parseId } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'

const router = Router()

router.get('/:id/credentials', requireBackupKey, (_req, res) => {
  res.status(410).json({
    error: 'Gone',
    message:
      'GET /api/storage-targets/:id/credentials is retired. Use POST /api/backup-jobs/:id/upload-url for S3 presigned uploads or PUT /api/backup-jobs/:id/upload for local uploads.',
  })
})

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
