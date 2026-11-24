import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../../../platform/index.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'
import { triggerProjectBackup } from './backup-jobs.trigger.js'

const router = Router({ mergeParams: true })

const triggerProjectBodySchema = z
  .object({
    storage_target_id: z.number().int().positive().optional(),
  })
  .optional()

router.use(requireAuth)

router.post(
  '/',
  wrap(async (req, res) => {
    const projectId = parseId(req.params.projectId, 'project ID')
    const body = parseOrThrow(triggerProjectBodySchema, req.body)

    const job = await triggerProjectBackup(projectId, {
      mode: 'manual',
      storageTargetId: body?.storage_target_id,
    })

    if (job.status === 'triggered' || job.status === 'in_progress' || job.status === 'success') {
      res.status(201).json(job)
    } else {
      res.status(502).json(job)
    }
  }),
)

export { router as projectTriggerRouter }
