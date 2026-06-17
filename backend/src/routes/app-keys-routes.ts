import { Router } from 'express'
import { createAppKey } from '../services/app-keys-service.js'
import { createAppKeySchema } from '../types/app-keys-schemas.js'
import { AppError } from '../utils/app-error.js'
import { wrap } from '../utils/wrap.js'

const router = Router({ mergeParams: true })

router.post(
  '/',
  wrap((req, res) => {
    const appId = Number(req.params.appId)
    if (isNaN(appId)) {
      throw new AppError('Invalid app ID', 400)
    }

    // Validate request body
    const parseResult = createAppKeySchema.safeParse(req.body)
    if (!parseResult.success) {
      const fieldErrors: Record<string, string[]> = {}
      for (const issue of parseResult.error.issues) {
        const field = issue.path.join('.')
        if (!fieldErrors[field]) {
          fieldErrors[field] = []
        }
        fieldErrors[field].push(issue.message)
      }
      throw new AppError('Validation failed', 400, true, fieldErrors)
    }

    const { label } = parseResult.data
    const key = createAppKey(appId, label)

    res.status(201).json(key)
  }),
)

export { router as appKeysRouter }
