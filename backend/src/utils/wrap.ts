import type { Request, Response, NextFunction } from 'express'

type Handler = (req: Request, res: Response, next: NextFunction) => void

export function wrap(fn: Handler): Handler {
  return (req, res, next) => {
    try {
      fn(req, res, next)
    } catch (error) {
      next(error)
    }
  }
}
