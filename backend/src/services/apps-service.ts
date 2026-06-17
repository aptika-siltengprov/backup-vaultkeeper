import { db } from './auth-service.js'
import { AppError } from '../utils/app-error.js'
import { appValidationSchema } from '../types/app-schemas.js'
import type { AppValidationInput } from '../types/app-schemas.js'
import fs from 'node:fs'
import path from 'node:path'

export interface App {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logo_path: string | null
  created_at: string
  updated_at: string
  tags: string[]
  deleted_at: string | null
}

interface AppRow {
  id: number
  name: string
  url: string
  description: string | null
  status: 'active' | 'inactive'
  logo_path: string | null
  created_at: string
  updated_at: string
  tags_list: string | null
  deleted_at: string | null
}

function mapRowToApp(row: AppRow): App {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    description: row.description,
    status: row.status,
    logo_path: row.logo_path,
    created_at: row.created_at,
    updated_at: row.updated_at,
    tags: row.tags_list ? row.tags_list.split(',') : [],
    deleted_at: row.deleted_at,
  }
}

function syncTags(appId: number, tags: string[]): void {
  db.prepare('DELETE FROM app_tags WHERE app_id = ?').run(appId)
  for (const tagName of tags) {
    const trimmedTag = tagName.trim()
    if (!trimmedTag) continue
    db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(trimmedTag)
    const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(trimmedTag) as { id: number }
    db.prepare('INSERT OR IGNORE INTO app_tags (app_id, tag_id) VALUES (?, ?)').run(appId, tag.id)
  }
}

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
      return trimmed
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    }
  }
  return []
}

export interface ValidatedAppInput {
  data: AppValidationInput
  clearLogo: boolean
}

export function validateAppInput(body: Record<string, unknown>): ValidatedAppInput {
  if (body.tags !== undefined) {
    body.tags = preprocessTags(body.tags)
  }

  const clearLogo = body.clearLogo === 'true' || body.clearLogo === true
  delete body.clearLogo

  const parseResult = appValidationSchema.safeParse(body)
  if (!parseResult.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of parseResult.error.issues) {
      const field = issue.path.join('.')
      if (!fieldErrors[field]) {
        fieldErrors[field] = []
      }
      fieldErrors[field].push(issue.message)
    }
    throw new AppError('Validation failed', 400, true, fieldErrors)
  }

  return { data: parseResult.data, clearLogo }
}

export function listApps(): App[] {
  const rows = db
    .prepare(
      `
    SELECT a.*, group_concat(t.name) as tags_list
    FROM apps a
    LEFT JOIN app_tags at ON a.id = at.app_id
    LEFT JOIN tags t ON t.id = at.tag_id
    WHERE a.deleted_at IS NULL
    GROUP BY a.id
    ORDER BY a.created_at DESC
  `,
    )
    .all() as AppRow[]

  return rows.map(mapRowToApp)
}

export function getAppById(id: number): App | null {
  const row = db
    .prepare(
      `
    SELECT a.*, group_concat(t.name) as tags_list
    FROM apps a
    LEFT JOIN app_tags at ON a.id = at.app_id
    LEFT JOIN tags t ON t.id = at.tag_id
    WHERE a.id = ? AND a.deleted_at IS NULL
    GROUP BY a.id
  `,
    )
    .get(id) as AppRow | undefined

  if (!row) return null

  return mapRowToApp(row)
}

export function createApp(data: AppValidationInput, logoFile?: Express.Multer.File): App {
  const now = new Date().toISOString()

  // Enforce name uniqueness
  const existing = db
    .prepare('SELECT id FROM apps WHERE name = ? AND deleted_at IS NULL')
    .get(data.name) as { id: number } | undefined
  if (existing) {
    throw new AppError('App name must be unique', 400, true, { name: ['App name must be unique'] })
  }

  // Insert app
  const logoPath = logoFile ? `uploads/logos/${logoFile.filename}` : null
  const stmt = db.prepare(`
    INSERT INTO apps (name, url, description, status, logo_path, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  const result = stmt.run(
    data.name,
    data.url,
    data.description || null,
    data.status,
    logoPath,
    now,
    now,
  )
  const appId = result.lastInsertRowid as number

  if (data.tags && Array.isArray(data.tags)) {
    syncTags(appId, data.tags)
  }

  return getAppById(appId)!
}

export function updateApp(
  id: number,
  data: AppValidationInput,
  logoFile?: Express.Multer.File,
  clearLogo?: boolean,
): App {
  const existingApp = getAppById(id)
  if (!existingApp) {
    throw new AppError('App not found', 404)
  }

  // Enforce name uniqueness (excluding current app)
  const existingWithName = db
    .prepare('SELECT id FROM apps WHERE name = ? AND id != ? AND deleted_at IS NULL')
    .get(data.name, id) as { id: number } | undefined
  if (existingWithName) {
    throw new AppError('App name must be unique', 400, true, { name: ['App name must be unique'] })
  }

  const now = new Date().toISOString()
  let logoPath = existingApp.logo_path

  if (logoFile) {
    // Delete old logo file from disk if it exists
    if (existingApp.logo_path) {
      const oldFilePath = path.resolve(process.cwd(), existingApp.logo_path)
      if (fs.existsSync(oldFilePath)) {
        fs.unlinkSync(oldFilePath)
      }
    }
    logoPath = `uploads/logos/${logoFile.filename}`
  } else if (clearLogo && existingApp.logo_path) {
    // Explicitly clear logo without uploading a new one
    const oldFilePath = path.resolve(process.cwd(), existingApp.logo_path)
    if (fs.existsSync(oldFilePath)) {
      fs.unlinkSync(oldFilePath)
    }
    logoPath = null
  }

  // Update app fields
  db.prepare(
    `
    UPDATE apps
    SET name = ?, url = ?, description = ?, status = ?, logo_path = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(
    data.name,
    data.url,
    data.description !== undefined ? data.description : existingApp.description,
    data.status,
    logoPath,
    now,
    id,
  )

  if (data.tags && Array.isArray(data.tags)) {
    syncTags(id, data.tags)
  }

  return getAppById(id)!
}

export function deleteApp(id: number): void {
  const existingApp = getAppById(id)
  if (!existingApp) {
    return
  }

  // Delete logo file from disk if it exists
  if (existingApp.logo_path) {
    const filePath = path.resolve(process.cwd(), existingApp.logo_path)
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  }

  // Delete app tags association
  db.prepare('DELETE FROM app_tags WHERE app_id = ?').run(id)

  const now = new Date().toISOString()

  // Update apps table to set deleted_at and clear logo_path
  db.prepare('UPDATE apps SET deleted_at = ?, logo_path = NULL WHERE id = ?').run(now, id)

  // Cascade soft-revocation: set revoked_at to same timestamp for all active keys (revoked_at IS NULL)
  db.prepare('UPDATE app_keys SET revoked_at = ? WHERE app_id = ? AND revoked_at IS NULL').run(
    now,
    id,
  )
}

export function listAllTags(): string[] {
  const rows = db
    .prepare(
      `
    SELECT DISTINCT t.name FROM tags t
    INNER JOIN app_tags at ON t.id = at.tag_id
    ORDER BY t.name ASC
  `,
    )
    .all() as { name: string }[]

  return rows.map((r) => r.name)
}
