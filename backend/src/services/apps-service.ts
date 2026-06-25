import { db } from '../db.js'
import { revokeAllKeysForApp } from './app-keys-service.js'
import { removeLogo } from './logo-store.js'
import { rejectActiveForApp } from './backup-jobs-service.js'
import { AppError } from '../utils/app-error.js'
import { appValidationSchema } from '../types/app-schemas.js'
import type { AppValidationInput } from '../types/app-schemas.js'
import { generateTriggerToken, hashKey } from '../utils/crypto.js'
import { encrypt, decrypt } from '../utils/encryption.js'
import { config } from '../config/index.js'
import cron from 'node-cron'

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
  default_storage_target_id: number | null
  default_storage_target: {
    name: string
    status: 'active' | 'inactive'
  } | null
  backup_schedule: string | null
  verification_schedule: string | null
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
  default_storage_target_id: number | null
  default_storage_target_name: string | null
  default_storage_target_status: 'active' | 'inactive' | null
  backup_schedule: string | null
  verification_schedule: string | null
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
    default_storage_target_id: row.default_storage_target_id,
    default_storage_target: row.default_storage_target_id
      ? {
          name: row.default_storage_target_name || '',
          status: row.default_storage_target_status || 'active',
        }
      : null,
    backup_schedule: row.backup_schedule,
    verification_schedule: row.verification_schedule,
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

function validateDefaultStorageTargetId(targetId: number | null | undefined): void {
  if (targetId === undefined || targetId === null) return

  // Query db to check if it exists, is not soft-deleted, and status = 'active'
  const target = db
    .prepare('SELECT id, status, deleted_at FROM storage_targets WHERE id = ?')
    .get(targetId) as { id: number; status: string; deleted_at: string | null } | undefined

  if (!target || target.deleted_at !== null || target.status !== 'active') {
    throw new AppError('Validation failed', 400, true, {
      default_storage_target_id: ['Storage Target does not exist or is inactive'],
    })
  }
}

export function validateAppInput(body: Record<string, unknown>): ValidatedAppInput {
  if (body.tags !== undefined) {
    body.tags = preprocessTags(body.tags)
  }

  if (body.default_storage_target_id !== undefined && body.default_storage_target_id !== null) {
    if (typeof body.default_storage_target_id === 'string') {
      const trimmed = body.default_storage_target_id.trim()
      if (trimmed === '' || trimmed === 'null') {
        body.default_storage_target_id = null
      } else {
        const parsed = Number(trimmed)
        body.default_storage_target_id = isNaN(parsed) ? body.default_storage_target_id : parsed
      }
    }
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

  const data = parseResult.data
  if (
    data.backup_schedule &&
    data.backup_schedule.trim() !== '' &&
    !cron.validate(data.backup_schedule)
  ) {
    throw new AppError('Validation failed', 400, true, {
      backup_schedule: ['Invalid cron expression'],
    })
  }

  if (
    data.verification_schedule &&
    data.verification_schedule.trim() !== '' &&
    !cron.validate(data.verification_schedule)
  ) {
    throw new AppError('Validation failed', 400, true, {
      verification_schedule: ['Invalid cron expression'],
    })
  }

  return { data, clearLogo }
}

export type SchedulableApp = Pick<
  App,
  'id' | 'name' | 'default_storage_target_id' | 'backup_schedule' | 'verification_schedule'
>

export function listSchedulableApps(): SchedulableApp[] {
  return db
    .prepare(
      `SELECT id, name, default_storage_target_id, backup_schedule, verification_schedule
       FROM apps
       WHERE deleted_at IS NULL
         AND (backup_schedule IS NOT NULL OR verification_schedule IS NOT NULL)`,
    )
    .all() as SchedulableApp[]
}

export function listApps(): App[] {
  const rows = db
    .prepare(
      `
    SELECT 
      a.*, 
      group_concat(t.name) as tags_list,
      st.name AS default_storage_target_name,
      st.status AS default_storage_target_status
    FROM apps a
    LEFT JOIN app_tags at ON a.id = at.app_id
    LEFT JOIN tags t ON t.id = at.tag_id
    LEFT JOIN storage_targets st ON a.default_storage_target_id = st.id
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
    SELECT 
      a.*, 
      group_concat(t.name) as tags_list,
      st.name AS default_storage_target_name,
      st.status AS default_storage_target_status
    FROM apps a
    LEFT JOIN app_tags at ON a.id = at.app_id
    LEFT JOIN tags t ON t.id = at.tag_id
    LEFT JOIN storage_targets st ON a.default_storage_target_id = st.id
    WHERE a.id = ? AND a.deleted_at IS NULL
    GROUP BY a.id
  `,
    )
    .get(id) as AppRow | undefined

  if (!row) return null

  return mapRowToApp(row)
}

export function createApp(
  data: AppValidationInput,
  logoPath?: string,
): App & { trigger_token: string } {
  const now = new Date().toISOString()

  // Enforce name uniqueness
  const existing = db
    .prepare('SELECT id FROM apps WHERE name = ? AND deleted_at IS NULL')
    .get(data.name) as { id: number } | undefined
  if (existing) {
    throw new AppError('App name must be unique', 400, true, { name: ['App name must be unique'] })
  }

  validateDefaultStorageTargetId(data.default_storage_target_id)

  const plainToken = generateTriggerToken()
  const hash = hashKey(plainToken)
  const encrypted = encrypt(plainToken, config.betterAuthSecret)

  // Insert app
  const finalLogoPath = logoPath ?? null
  const stmt = db.prepare(`
    INSERT INTO apps (name, url, description, status, logo_path, trigger_token_hash, trigger_token_encrypted, default_storage_target_id, backup_schedule, verification_schedule, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const result = stmt.run(
    data.name,
    data.url,
    data.description || null,
    data.status,
    finalLogoPath,
    hash,
    encrypted,
    data.default_storage_target_id ?? null,
    data.backup_schedule ?? null,
    data.verification_schedule ?? null,
    now,
    now,
  )
  const appId = result.lastInsertRowid as number

  if (data.tags && Array.isArray(data.tags)) {
    syncTags(appId, data.tags)
  }

  const app = getAppById(appId)!
  return {
    ...app,
    trigger_token: plainToken,
  }
}

export function updateApp(id: number, data: AppValidationInput, newLogoPath?: string | null): App {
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

  validateDefaultStorageTargetId(data.default_storage_target_id)

  const now = new Date().toISOString()
  let logoPath = existingApp.logo_path

  if (newLogoPath !== undefined) {
    if (existingApp.logo_path) {
      removeLogo(existingApp.logo_path)
    }
    logoPath = newLogoPath
  }

  // Update app fields
  db.prepare(
    `
    UPDATE apps
    SET name = ?, url = ?, description = ?, status = ?, logo_path = ?, default_storage_target_id = ?, backup_schedule = ?, verification_schedule = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(
    data.name,
    data.url,
    data.description !== undefined ? data.description : existingApp.description,
    data.status,
    logoPath,
    data.default_storage_target_id !== undefined
      ? data.default_storage_target_id
      : existingApp.default_storage_target_id,
    data.backup_schedule !== undefined ? data.backup_schedule : existingApp.backup_schedule,
    data.verification_schedule !== undefined
      ? data.verification_schedule
      : existingApp.verification_schedule,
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

  if (existingApp.logo_path) {
    removeLogo(existingApp.logo_path)
  }

  const now = new Date().toISOString()

  db.transaction(() => {
    // Transition active backup jobs to rejected before deleting the app
    rejectActiveForApp(id)

    // Update apps table to set deleted_at and clear logo_path and trigger tokens
    db.prepare(
      `
      UPDATE apps
      SET deleted_at = ?, logo_path = NULL, trigger_token_hash = NULL, trigger_token_encrypted = NULL
      WHERE id = ?
    `,
    ).run(now, id)

    // Cascade soft-revocation: revoke all active keys for this app
    revokeAllKeysForApp(id, now)
  })()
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

export function getDecryptedTriggerToken(appId: number): string | null {
  const app = db
    .prepare('SELECT trigger_token_encrypted FROM apps WHERE id = ? AND deleted_at IS NULL')
    .get(appId) as { trigger_token_encrypted: string | null } | undefined
  if (!app || !app.trigger_token_encrypted) {
    return null
  }
  return decrypt(app.trigger_token_encrypted, config.betterAuthSecret)
}

export function regenerateTriggerToken(appId: number): { trigger_token: string } {
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(appId)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  const plainToken = generateTriggerToken()
  const hash = hashKey(plainToken)
  const encrypted = encrypt(plainToken, config.betterAuthSecret)
  const now = new Date().toISOString()

  db.prepare(
    `
    UPDATE apps
    SET trigger_token_hash = ?, trigger_token_encrypted = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(hash, encrypted, now, appId)

  return { trigger_token: plainToken }
}
