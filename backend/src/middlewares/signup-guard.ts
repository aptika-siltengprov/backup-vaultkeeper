import type { Request, Response, NextFunction } from 'express'

export function signUpGuard() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method === 'POST' && req.path.includes('/sign-up/')) {
      res.status(403).json({ message: 'Sign-up is disabled' })
      return
    }
    next()
  }
}
