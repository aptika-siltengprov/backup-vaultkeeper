import type { Request, Response, NextFunction } from 'express'

type Handler = (req: Request, res: Response, next: NextFunction) => void | Promise<void>

export function wrap(
  fn: Handler,
): (req: Request, res: Response, next: NextFunction) => void | Promise<void> {
  return (req, res, next) => {
    try {
      const result = fn(req, res, next)
      if (result && typeof result.catch === 'function') {
        return result.catch(next)
      }
      return result
    } catch (error) {
      next(error)
    }
  }
}
