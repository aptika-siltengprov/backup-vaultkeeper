import type { Request, Response, NextFunction } from 'express'
import { authenticateAppKey } from './app-keys.store.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      appId?: number
    }
  }
}

export function requireAppKey(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }

  const token = authHeader.slice(7)
  if (!token) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }

  const result = authenticateAppKey(token)
  if (!result) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }

  req.appId = result.appId
  next()
}
