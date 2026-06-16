import type { Request, Response, NextFunction } from 'express'
import { appValidationSchema } from '../types/app-schemas.js'
import { AppError } from '../utils/app-error.js'
import {
  createApp,
  updateApp,
  deleteApp,
  listApps,
  getAppById,
  listAllTags,
} from '../services/apps-service.js'

// Helper to preprocess tags input from multipart/form-data
function preprocessTags(tagsInput: unknown): string[] | undefined {
  if (tagsInput === undefined) return undefined
  if (Array.isArray(tagsInput)) return tagsInput.map((t) => String(t).trim())
  if (typeof tagsInput === 'string') {
    const trimmed = tagsInput.trim()
    if (!trimmed) return []
    try {
      const parsed = JSON.parse(trimmed) as unknown
      if (Array.isArray(parsed)) return parsed.map((t) => String(t).trim())
    } catch {
      // Fall back to comma-separated list
      return trimmed
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    }
  }
  return []
}

export function listAppsHandler(_req: Request, res: Response, next: NextFunction): void {
  try {
    const apps = listApps()
    res.status(200).json(apps)
  } catch (error) {
    next(error)
  }
}

export function getAppByIdHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const app = getAppById(id)
    if (!app) {
      throw new AppError('App not found', 404)
    }

    res.status(200).json(app)
  } catch (error) {
    next(error)
  }
}

export function createAppHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const body = req.body as Record<string, unknown>
    // Preprocess tags since it can be stringified array or comma-separated from form-data
    if (body.tags !== undefined) {
      body.tags = preprocessTags(body.tags)
    }

    const parseResult = appValidationSchema.safeParse(body)
    if (!parseResult.success) {
      const errorMsg = parseResult.error.issues.map((issue) => issue.message).join(', ')
      throw new AppError(errorMsg, 400)
    }

    const app = createApp(parseResult.data, req.file)
    res.status(201).json(app)
  } catch (error) {
    next(error)
  }
}

export function updateAppHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const body = req.body as Record<string, unknown>
    if (body.tags !== undefined) {
      body.tags = preprocessTags(body.tags)
    }

    // Extract clearLogo flag before Zod validation (not part of the schema)
    const clearLogo = body.clearLogo === 'true' || body.clearLogo === true
    delete body.clearLogo

    const parseResult = appValidationSchema.safeParse(body)
    if (!parseResult.success) {
      const errorMsg = parseResult.error.issues.map((issue) => issue.message).join(', ')
      throw new AppError(errorMsg, 400)
    }

    const app = updateApp(id, parseResult.data, req.file, clearLogo)
    res.status(200).json(app)
  } catch (error) {
    next(error)
  }
}

export function deleteAppHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const id = Number(req.params.id)
    if (isNaN(id)) {
      throw new AppError('Invalid app ID', 400)
    }

    const existing = getAppById(id)
    if (!existing) {
      throw new AppError('App not found', 404)
    }

    deleteApp(id)
    res.status(204).end()
  } catch (error) {
    next(error)
  }
}

export function listAllTagsHandler(_req: Request, res: Response, next: NextFunction): void {
  try {
    const tags = listAllTags()
    res.status(200).json(tags)
  } catch (error) {
    next(error)
  }
}
