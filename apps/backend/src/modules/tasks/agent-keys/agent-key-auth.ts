import type { Request, Response, NextFunction } from 'express'
import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit'
import { config } from '../../../config/index.js'
import { db } from '../../../db.js'
import { requireAuth } from '../../../platform/index.js'
import { AppError } from '../../../utils/app-error.js'
import { AGENT_KEY_PREFIX } from './agent-keys.schemas.js'
import { authenticateAgentKey, type AgentKeyAuthContext } from './agent-keys.store.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      agentKey?: AgentKeyAuthContext
    }
  }
}

const preAuthIpLimiter = rateLimit({
  windowMs: config.authRateLimitWindowMs,
  max: config.authRateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401 && res.statusCode !== 403,
})

const perKeyLimiters = new Map<string, RateLimitRequestHandler>()

function getPerKeyLimiter(max: number, windowMs: number): RateLimitRequestHandler {
  const cacheKey = `${max}:${windowMs}`
  let limiter = perKeyLimiters.get(cacheKey)
  if (!limiter) {
    limiter = rateLimit({
      windowMs,
      max,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req) => `agent_key:${req.agentKey!.keyId}`,
      validate: { keyGeneratorIpFallback: false },
    })
    perKeyLimiters.set(cacheKey, limiter)
  }
  return limiter
}

const TASKS_AGENT_PATHS =
  /^\/api\/(?:tasks|subtasks|comments|milestones|task-labels|my-focus|projects)(?:\/.*)?$/

export function isTasksAgentPath(path: string): boolean {
  return TASKS_AGENT_PATHS.test(path)
}

export function isAgentKeyBearerRequest(req: Request): boolean {
  const authHeader = req.headers.authorization
  return typeof authHeader === 'string' && authHeader.startsWith(`Bearer ${AGENT_KEY_PREFIX}`)
}

export function requireTasksAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    preAuthIpLimiter(req, res, (err) => {
      if (err) {
        next(err)
        return
      }

      const rawKey = authHeader.slice(7).trim()
      if (!rawKey || !rawKey.startsWith(AGENT_KEY_PREFIX)) {
        res.status(401).json({ message: 'Unauthorized' })
        return
      }

      const result = authenticateAgentKey(rawKey)
      if (result.status === 'invalid') {
        res.status(401).json({ message: 'Unauthorized' })
        return
      }

      req.agentKey = result.context
      res.locals.user = {
        id: result.context.userId,
        name: result.context.userName,
        email: result.context.userEmail,
      }

      const max = result.context.rateLimitMax ?? config.agentKeyRateLimitMaxRequests
      const windowMs =
        result.context.rateLimitWindowSeconds !== null
          ? result.context.rateLimitWindowSeconds * 1000
          : config.agentKeyRateLimitWindowMs

      const limiter = getPerKeyLimiter(max, windowMs)
      limiter(req, res, next)
    })
    return
  }

  void requireAuth(req, res, next)
}

export function forbidAgentKey(req: Request, res: Response, next: NextFunction): void {
  if (req.agentKey) {
    res.status(403).json({ message: 'Agent keys cannot perform this action' })
    return
  }
  next()
}

export function assertAgentProjectAccess(req: Request, projectId: number): void {
  if (!req.agentKey) return

  const project = db.prepare('SELECT id, archived_at FROM projects WHERE id = ?').get(projectId) as
    { id: number; archived_at: string | null } | undefined

  if (!project) {
    throw new AppError('Project not found', 404)
  }

  if (project.archived_at !== null) {
    throw new AppError('Project is archived', 403)
  }

  if (req.agentKey.projectIds !== null && !req.agentKey.projectIds.includes(projectId)) {
    throw new AppError('Agent key does not have access to this project', 403)
  }
}

export function getAgentAllowedProjectIds(req: Request): number[] | null {
  return req.agentKey?.projectIds ?? null
}

export function isAgentRequest(req: Request): boolean {
  return Boolean(req.agentKey)
}

export function filterByAgentProjects<T extends { projectId: number }>(
  req: Request,
  items: T[],
): T[] {
  const allowed = getAgentAllowedProjectIds(req)
  if (!allowed) return items
  return items.filter((item) => allowed.includes(item.projectId))
}

export function assertAgentSubtaskAccess(req: Request, subtaskId: number): void {
  if (!req.agentKey) return
  const row = db
    .prepare(
      `
    SELECT t.project_id
    FROM subtasks s
    INNER JOIN tasks t ON t.id = s.task_id
    WHERE s.id = ?
  `,
    )
    .get(subtaskId) as { project_id: number } | undefined
  if (!row) {
    throw new AppError('Subtask not found', 404)
  }
  assertAgentProjectAccess(req, row.project_id)
}

export function assertAgentMilestoneAccess(req: Request, milestoneId: number): void {
  if (!req.agentKey) return
  const row = db.prepare('SELECT project_id FROM milestones WHERE id = ?').get(milestoneId) as
    { project_id: number } | undefined
  if (!row) {
    throw new AppError('Milestone not found', 404)
  }
  assertAgentProjectAccess(req, row.project_id)
}
