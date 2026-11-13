import { Router } from 'express'
import { wrap } from '../../../utils/wrap.js'
import { parseOrThrow, parseId } from '../../../utils/validation.js'
import { requireAuth } from '../../../services/auth-service.js'
import { updateMilestoneSchema } from './milestones.schemas.js'
import { updateMilestone, deleteMilestone } from './milestones.store.js'

const router = Router()

router.use(requireAuth)

router.patch(
  '/:milestoneId',
  wrap((req, res) => {
    const milestoneId = parseId(req.params.milestoneId, 'Milestone ID')
    const input = parseOrThrow(updateMilestoneSchema, req.body)
    const milestone = updateMilestone(milestoneId, input)
    res.json(milestone)
  }),
)

router.delete(
  '/:milestoneId',
  wrap((req, res) => {
    const milestoneId = parseId(req.params.milestoneId, 'Milestone ID')
    deleteMilestone(milestoneId)
    res.status(204).end()
  }),
)

export { router as milestonesRouter }
