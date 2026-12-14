import { Router } from 'express'
import { filterByAgentProjects, requireTasksAuth } from '../agent-keys/agent-key-auth.js'
import { AppError } from '../../../utils/app-error.js'
import { isValidCalendarDate } from '../../../utils/validation.js'
import { getMyFocus } from './my-focus.store.js'
import { wrap } from '../../../utils/wrap.js'

const router = Router()

router.use(requireTasksAuth)

router.get(
  '/',
  wrap((req, res) => {
    const rawToday = req.query.today
    let today: string
    if (rawToday === undefined || rawToday === '') {
      today = new Date().toISOString().slice(0, 10)
    } else {
      if (typeof rawToday !== 'string') {
        throw new AppError('Invalid today date; expected YYYY-MM-DD', 400)
      }
      const candidate = rawToday.trim()
      if (!isValidCalendarDate(candidate)) {
        throw new AppError('Invalid today date; expected YYYY-MM-DD', 400)
      }
      today = candidate
    }

    const result = getMyFocus(today)
    res.json({
      today: result.today,
      overdue: filterByAgentProjects(req, result.overdue),
      inProgress: filterByAgentProjects(req, result.inProgress),
      dueNext7Days: filterByAgentProjects(req, result.dueNext7Days),
    })
  }),
)

export { router as myFocusRouter }
