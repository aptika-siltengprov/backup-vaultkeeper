import { Router, type Response } from 'express'
import { requireAuth } from '../../platform/index.js'
import { parseId } from '../../utils/validation.js'
import { wrap } from '../../utils/wrap.js'
import { listProjectHubSummaries, pinProject, unpinProject } from './project-hub.store.js'

const router = Router()

function getUserId(res: Response): string {
  const user = res.locals.user as { id: string }
  return user.id
}

router.use(requireAuth)

router.get(
  '/summaries',
  wrap((_req, res) => {
    const projects = listProjectHubSummaries(getUserId(res))
    res.json({ projects })
  }),
)

router.put(
  '/pins/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'projectId')
    pinProject(getUserId(res), projectId)
    res.json({ ok: true })
  }),
)

router.delete(
  '/pins/:projectId',
  wrap((req, res) => {
    const projectId = parseId(req.params.projectId, 'projectId')
    unpinProject(getUserId(res), projectId)
    res.json({ ok: true })
  }),
)

export { router as projectHubRouter }
