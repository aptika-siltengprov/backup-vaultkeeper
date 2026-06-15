import type { NextFunction, Request, Response } from 'express'
import type { UserResponse } from '../types/index.js'
import { listUsers } from '../services/auth-service.js'

export function listUsersHandler(
  _req: Request,
  res: Response<UserResponse[]>,
  _next: NextFunction,
): void {
  const users = listUsers()
  res.json(users)
}
