import type { Request, Response, NextFunction } from 'express'

export function signUpGuard(authMode: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (authMode === 'full' && req.method === 'POST' && req.path.includes('/sign-up/')) {
      res.status(403).json({ message: 'Sign-up is disabled' })
      return
    }
    next()
  }
}
