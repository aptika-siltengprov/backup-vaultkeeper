import { db } from './auth-service.js'
import { initDatabase } from './db-init-service.js'
import { AppError } from '../utils/app-error.js'
import type { AppValidationInput } from '../types/app-schemas.js'
import fs from 'node:fs'
import path from 'node:path'

// Ensure tables are initialized when the service is loaded
initDatabase()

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
}

export function listApps(): App[] {
  const rows = db
    .prepare(
      `
    SELECT a.*, group_concat(t.name) as tags_list
    FROM apps a
    LEFT JOIN app_tags at ON a.id = at.app_id
    LEFT JOIN tags t ON t.id = at.tag_id
    GROUP BY a.id
    ORDER BY a.created_at DESC
  `,
    )
    .all() as AppRow[]

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    url: row.url,
    description: row.description,
    status: row.status,
    logo_path: row.logo_path,
    created_at: row.created_at,
    updated_at: row.updated_at,
    tags: row.tags_list ? row.tags_list.split(',') : [],
  }))
}

export function getAppById(id: number): App | null {
  const row = db
    .prepare(
      `
    SELECT a.*, group_concat(t.name) as tags_list
    FROM apps a
    LEFT JOIN app_tags at ON a.id = at.app_id
    LEFT JOIN tags t ON t.id = at.tag_id
    WHERE a.id = ?
    GROUP BY a.id
  `,
    )
    .get(id) as AppRow | undefined

  if (!row) return null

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
  }
}

export function createApp(data: AppValidationInput, logoFile?: Express.Multer.File): App {
  const now = new Date().toISOString()

  // Enforce name uniqueness
  const existing = db.prepare('SELECT id FROM apps WHERE name = ?').get(data.name) as
    | { id: number }
    | undefined
  if (existing) {
    throw new AppError('App name must be unique', 400)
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

  // Sync tags
  if (data.tags && Array.isArray(data.tags)) {
    for (const tagName of data.tags) {
      const trimmedTag = tagName.trim()
      if (!trimmedTag) continue
      // Insert tag if it doesn't exist
      db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(trimmedTag)
      const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(trimmedTag) as { id: number }
      // Link tag to app
      db.prepare('INSERT OR IGNORE INTO app_tags (app_id, tag_id) VALUES (?, ?)').run(appId, tag.id)
    }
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
    .prepare('SELECT id FROM apps WHERE name = ? AND id != ?')
    .get(data.name, id) as { id: number } | undefined
  if (existingWithName) {
    throw new AppError('App name must be unique', 400)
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

  // Sync tags: delete old ones and insert new ones
  if (data.tags && Array.isArray(data.tags)) {
    db.prepare('DELETE FROM app_tags WHERE app_id = ?').run(id)
    for (const tagName of data.tags) {
      const trimmedTag = tagName.trim()
      if (!trimmedTag) continue
      db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)').run(trimmedTag)
      const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(trimmedTag) as { id: number }
      db.prepare('INSERT OR IGNORE INTO app_tags (app_id, tag_id) VALUES (?, ?)').run(id, tag.id)
    }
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

  // Delete app row
  db.prepare('DELETE FROM apps WHERE id = ?').run(id)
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
