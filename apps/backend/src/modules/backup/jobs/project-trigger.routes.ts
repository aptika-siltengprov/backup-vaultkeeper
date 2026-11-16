import { Router } from 'express'
import { requireAuth } from '../../../platform/index.js'
import { parseId } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'
import { triggerProjectBackup } from './backup-jobs.trigger.js'

const router = Router({ mergeParams: true })

router.use(requireAuth)

router.post(
  '/',
  wrap(async (req, res) => {
    const projectId = parseId(req.params.projectId, 'project ID')
    const storageTargetId =
      typeof req.body?.storage_target_id === 'number' ? req.body.storage_target_id : undefined

    const job = await triggerProjectBackup(projectId, {
      mode: 'manual',
      storageTargetId,
    })

    res.status(201).json(job)
  }),
)

export { router as projectTriggerRouter }
