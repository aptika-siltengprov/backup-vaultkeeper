import { db } from './auth-service.js'
import { generateKey, hashKey } from '../utils/crypto.js'
import { AppError } from '../utils/app-error.js'

// Re-export for consumers that import these from this module
export { generateKey, hashKey }
import type {
  CreateAppKeyResponse,
  AppKeyMetadataResponse,
  GlobalAppKeyResponse,
} from '../types/index.js'

export function createAppKey(appId: number, label: string): CreateAppKeyResponse {
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(appId)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  const rawKey = generateKey()
  const keyPrefix = rawKey.slice(0, 8)
  const keyHash = hashKey(rawKey)
  const now = new Date().toISOString()

  const id = db.transaction(() => {
    // Check label uniqueness among active keys per App
    const existingKey = db
      .prepare('SELECT id FROM app_keys WHERE app_id = ? AND label = ? AND revoked_at IS NULL')
      .get(appId, label)
    if (existingKey) {
      throw new AppError('Key label must be unique for this app', 400, true, {
        label: ['Key label must be unique for this app'],
      })
    }

    const result = db
      .prepare(
        `
      INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
      VALUES (?, ?, ?, ?, ?)
    `,
      )
      .run(appId, label, keyHash, keyPrefix, now)

    return result.lastInsertRowid as number
  })()

  return {
    id,
    label,
    key: rawKey,
    key_prefix: keyPrefix,
    created_at: now,
  }
}

export function listKeysByApp(appId: number): AppKeyMetadataResponse[] {
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(appId)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  return db
    .prepare(
      `
    SELECT id, label, key_prefix, last_used_at, revoked_at, created_at
    FROM app_keys
    WHERE app_id = ?
    ORDER BY created_at DESC
  `,
    )
    .all(appId) as AppKeyMetadataResponse[]
}

export function listAllKeys(): GlobalAppKeyResponse[] {
  return db
    .prepare(
      `
    SELECT ak.id, ak.label, ak.key_prefix, ak.last_used_at, ak.revoked_at, ak.created_at,
           a.id as app_id, a.name as app_name
    FROM app_keys ak
    INNER JOIN apps a ON ak.app_id = a.id
    WHERE a.deleted_at IS NULL
    ORDER BY ak.created_at DESC
  `,
    )
    .all() as GlobalAppKeyResponse[]
}

export function revokeKey(keyId: number, appId: number): void {
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(appId)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  const key = db
    .prepare('SELECT id FROM app_keys WHERE id = ? AND app_id = ?')
    .get(keyId, appId) as { id: number } | undefined
  if (!key) {
    throw new AppError('Key not found', 404)
  }

  const now = new Date().toISOString()
  db.prepare('UPDATE app_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL').run(
    now,
    keyId,
  )
}

export function revokeAllKeysForApp(appId: number, revokedAt: string): void {
  db.prepare('UPDATE app_keys SET revoked_at = ? WHERE app_id = ? AND revoked_at IS NULL').run(
    revokedAt,
    appId,
  )
}

export function authenticateAppKey(rawToken: string): { appId: number } | null {
  const keyHash = hashKey(rawToken)

  const keyRow = db
    .prepare('SELECT id, app_id FROM app_keys WHERE key_hash = ? AND revoked_at IS NULL')
    .get(keyHash) as { id: number; app_id: number } | undefined

  if (!keyRow) return null

  const appRow = db
    .prepare("SELECT id FROM apps WHERE id = ? AND status = 'active' AND deleted_at IS NULL")
    .get(keyRow.app_id) as { id: number } | undefined

  if (!appRow) return null

  const now = new Date().toISOString()
  db.prepare('UPDATE app_keys SET last_used_at = ? WHERE id = ?').run(now, keyRow.id)

  return { appId: keyRow.app_id }
}
