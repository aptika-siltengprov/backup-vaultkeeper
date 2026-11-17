import type { Request, Response, NextFunction } from 'express'
import { authenticateBackupKey } from './backup-keys.store.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      projectId?: number
    }
  }
}

export function requireBackupKey(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  const rawKey = authHeader.slice(7).trim()
  if (!rawKey) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  const result = authenticateBackupKey(rawKey)
  if (result.status === 'invalid') {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  if (result.status === 'archived') {
    res.status(403).json({ error: 'Project is archived' })
    return
  }

  req.projectId = result.projectId
  next()
}
