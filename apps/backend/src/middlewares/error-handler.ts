import type { Request, Response, NextFunction } from 'express'
import { AppError } from '../utils/app-error.js'
import { logger } from '../utils/logger.js'
import { config } from '../config/index.js'

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError && err.isOperational) {
    res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
      ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
      ...(err.details ? err.details : {}),
    })
    return
  }

  logger.error('Unhandled error', { error: err.message, stack: err.stack })

  res.status(500).json({
    status: 'error',
    message: config.isProd ? 'Internal server error' : err.message,
  })
}
