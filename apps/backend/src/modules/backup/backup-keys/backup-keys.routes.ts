import { Router } from 'express'
import { requireAuth } from '../../../platform/index.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'
import { createBackupKeySchema } from './backup-keys.schemas.js'
import {
  createBackupKey,
  listAllBackupKeys,
  listBackupKeysByProject,
  revokeBackupKey,
} from './backup-keys.store.js'

const router = Router({ mergeParams: true })

router.use(requireAuth)

router.post(
  '/',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'project ID')
    const { label } = parseOrThrow(createBackupKeySchema, req.body)
    const key = createBackupKey(projectId, label)
    res.status(201).json(key)
  }),
)

router.get(
  '/',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'project ID')
    const keys = listBackupKeysByProject(projectId)
    res.status(200).json(keys)
  }),
)

router.delete(
  '/:keyId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'project ID')
    const keyId = parseId(req.params.keyId, 'key ID')
    revokeBackupKey(keyId, projectId)
    res.status(204).end()
  }),
)

export { router as backupKeysRouter }

const globalRouter = Router()

globalRouter.use(requireAuth)

globalRouter.get(
  '/',
  wrap((_req, res) => {
    const keys = listAllBackupKeys()
    res.status(200).json(keys)
  }),
)

export { globalRouter as globalBackupKeysRouter }
