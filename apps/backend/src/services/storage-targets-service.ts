import { db } from '../db.js'
import type { StorageTargetResponse } from '../types/index.js'
import { AppError } from '../utils/app-error.js'
import {
  storageTargetValidationSchema,
  storageTargetUpdateSchema,
} from '../types/storage-targets-schemas.js'
import { testConnection } from './connection-testers/index.js'
import type { TestResult } from './connection-testers/index.js'
import { parseOrThrow } from '../utils/validation.js'
import { config } from '../config/index.js'
import { encrypt, decrypt, isEncrypted } from '../utils/encryption.js'

function encryptSecret(val: string | null | undefined): string | null {
  if (!val || typeof val !== 'string' || val.trim() === '') return null
  return encrypt(val, config.betterAuthSecret)
}

function decryptSecret(val: string | null | undefined): string | null {
  if (!val || typeof val !== 'string' || val.trim() === '') return null
  if (isEncrypted(val)) {
    try {
      return decrypt(val, config.betterAuthSecret)
    } catch {
      return val
    }
  }
  return val
}

/**
 * Helper to mask secret strings.
 */
export function maskSecret(
  value: string | null | undefined,
  type: 's3_access_key' | 's3_secret_key' | 'sftp_private_key' | 'sftp_password',
): string | undefined {
  if (!value) return undefined
  if (type === 's3_access_key') {
    if (value.length <= 4) {
      return '*'.repeat(value.length)
    }
    return '*'.repeat(value.length - 4) + value.slice(-4)
  }
  if (type === 's3_secret_key' || type === 'sftp_password') {
    return '••••••••'
  }
  if (type === 'sftp_private_key') {
    const firstLine = value.split('\n')[0]
    return firstLine + '...'
  }
  return undefined
}

/**
 * Lists all active (non-deleted) storage targets.
 * Secret fields are omitted entirely from the returned results.
 */
export function listStorageTargets(): StorageTargetResponse[] {
  const rows = db
    .prepare(
      `
      SELECT 
        id,
        name,
        type,
        status,
        description,
        created_at,
        updated_at,
        deleted_at,
        s3_endpoint,
        s3_region,
        s3_bucket,
        s3_path,
        local_path,
        sftp_host,
        sftp_port,
        sftp_username,
        sftp_path
      FROM storage_targets
      WHERE deleted_at IS NULL
      ORDER BY created_at DESC
      `,
    )
    .all() as StorageTargetResponse[]

  return rows
}

/**
 * Gets a single storage target by ID with secret fields omitted.
 */
export function getStorageTargetById(id: number): StorageTargetResponse | null {
  const row = db
    .prepare(
      `
      SELECT 
        id,
        name,
        type,
        status,
        description,
        created_at,
        updated_at,
        deleted_at,
        s3_endpoint,
        s3_region,
        s3_bucket,
        s3_access_key,
        s3_secret_key,
        s3_path,
        local_path,
        sftp_host,
        sftp_port,
        sftp_username,
        sftp_private_key,
        sftp_password,
        sftp_path
      FROM storage_targets
      WHERE id = ? AND deleted_at IS NULL
      `,
    )
    .get(id) as StorageTargetResponse | undefined

  if (!row) return null

  if (row.s3_access_key) row.s3_access_key = decryptSecret(row.s3_access_key)
  if (row.s3_secret_key) row.s3_secret_key = decryptSecret(row.s3_secret_key)
  if (row.sftp_private_key) row.sftp_private_key = decryptSecret(row.sftp_private_key)
  if (row.sftp_password) row.sftp_password = decryptSecret(row.sftp_password)

  return applyTypeConditionalMasks(row, row.type)
}

/**
 * Gets a single storage target by ID with raw, unmasked secrets.
 * Throws AppError(404) if not found or soft-deleted.
 */
export function getStorageTargetWithSecrets(id: number): StorageTargetResponse {
  const row = db
    .prepare(
      `
      SELECT 
        id, name, type, status, description, created_at, updated_at, deleted_at,
        s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path,
        local_path,
        sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_password, sftp_path
      FROM storage_targets
      WHERE id = ? AND deleted_at IS NULL
      `,
    )
    .get(id) as StorageTargetResponse | undefined

  if (!row) {
    throw new AppError('Storage target not found', 404)
  }

  if (row.s3_access_key) row.s3_access_key = decryptSecret(row.s3_access_key)
  if (row.s3_secret_key) row.s3_secret_key = decryptSecret(row.s3_secret_key)
  if (row.sftp_private_key) row.sftp_private_key = decryptSecret(row.sftp_private_key)
  if (row.sftp_password) row.sftp_password = decryptSecret(row.sftp_password)

  if (row.type === 's3') {
    delete row.sftp_private_key
    delete row.sftp_password
  } else if (row.type === 'sftp') {
    delete row.s3_access_key
    delete row.s3_secret_key
  } else {
    delete row.s3_access_key
    delete row.s3_secret_key
    delete row.sftp_private_key
    delete row.sftp_password
  }

  return row
}

/**
 * Applies type-conditional secret masking to a StorageTargetResponse.
 * Mutates and returns the same object.
 */
function applyTypeConditionalMasks(
  row: StorageTargetResponse,
  type: string,
): StorageTargetResponse {
  if (type === 's3') {
    row.s3_access_key = maskSecret(row.s3_access_key, 's3_access_key')
    row.s3_secret_key = maskSecret(row.s3_secret_key, 's3_secret_key')
    delete row.sftp_private_key
    delete row.sftp_password
  } else if (type === 'sftp') {
    row.sftp_private_key = maskSecret(row.sftp_private_key, 'sftp_private_key')
    row.sftp_password = maskSecret(row.sftp_password, 'sftp_password')
    delete row.s3_access_key
    delete row.s3_secret_key
  } else {
    // local type
    delete row.s3_access_key
    delete row.s3_secret_key
    delete row.sftp_private_key
    delete row.sftp_password
  }

  return row
}

/**
 * Creates a new storage target and returns it with secret fields omitted.
 */
export function createStorageTarget(body: Record<string, unknown>): StorageTargetResponse {
  const data = parseOrThrow(storageTargetValidationSchema, body)
  const now = new Date().toISOString()

  // Check name uniqueness among non-deleted targets
  const existing = db
    .prepare('SELECT id FROM storage_targets WHERE name = ? AND deleted_at IS NULL')
    .get(data.name) as { id: number } | undefined
  if (existing) {
    throw new AppError('Storage target name must be unique', 400, true, {
      name: ['Storage target name must be unique'],
    })
  }

  const stmt = db.prepare(`
    INSERT INTO storage_targets (
      name, type, status, description, created_at, updated_at,
      s3_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path,
      local_path,
      sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_password, sftp_path
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const s3_endpoint = data.type === 's3' ? data.s3_endpoint : null
  const s3_region = data.type === 's3' ? data.s3_region || null : null
  const s3_bucket = data.type === 's3' ? data.s3_bucket : null
  const s3_access_key = data.type === 's3' ? encryptSecret(data.s3_access_key) : null
  const s3_secret_key = data.type === 's3' ? encryptSecret(data.s3_secret_key) : null
  const s3_path = data.type === 's3' ? data.s3_path || null : null

  const local_path = data.type === 'local' ? data.local_path : null

  const sftp_host = data.type === 'sftp' ? data.sftp_host : null
  const sftp_port =
    data.type === 'sftp'
      ? data.sftp_port !== undefined && data.sftp_port !== null
        ? data.sftp_port
        : 22
      : null
  const sftp_username = data.type === 'sftp' ? data.sftp_username : null
  const sftp_private_key = data.type === 'sftp' ? encryptSecret(data.sftp_private_key) : null
  const sftp_password = data.type === 'sftp' ? encryptSecret(data.sftp_password) : null
  const sftp_path = data.type === 'sftp' ? data.sftp_path : null

  const result = stmt.run(
    data.name,
    data.type,
    data.status || 'active',
    data.description || null,
    now,
    now,
    s3_endpoint,
    s3_region,
    s3_bucket,
    s3_access_key,
    s3_secret_key,
    s3_path,
    local_path,
    sftp_host,
    sftp_port,
    sftp_username,
    sftp_private_key,
    sftp_password,
    sftp_path,
  )

  const targetId = result.lastInsertRowid as number

  // Confirmation check — minimal query, no secret columns
  const row = getRawStorageTargetRow(targetId)
  if (!row) {
    throw new AppError('Failed to retrieve created storage target', 500)
  }

  // Build response from known data — avoids re-fetching secrets
  const response: StorageTargetResponse = {
    id: targetId,
    name: data.name,
    type: data.type,
    status: data.status || ('active' as const),
    description: data.description || null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    s3_endpoint: s3_endpoint ?? null,
    s3_region: s3_region ?? null,
    s3_bucket: s3_bucket ?? null,
    s3_access_key: data.type === 's3' ? data.s3_access_key || null : null,
    s3_secret_key: data.type === 's3' ? data.s3_secret_key || null : null,
    s3_path: s3_path ?? null,
    local_path: local_path ?? null,
    sftp_host: sftp_host ?? null,
    sftp_port: sftp_port ?? null,
    sftp_username: sftp_username ?? null,
    sftp_private_key: data.type === 'sftp' ? data.sftp_private_key || null : null,
    sftp_password: data.type === 'sftp' ? data.sftp_password || null : null,
    sftp_path: sftp_path ?? null,
  }

  return applyTypeConditionalMasks(response, data.type)
}

/**
 * Confirms a storage target row exists, selecting only id/name/type.
 * Used internally by create/update to avoid touching secret columns.
 */
function getRawStorageTargetRow(id: number): { id: number; name: string; type: string } | null {
  const row = db
    .prepare('SELECT id, name, type FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(id) as { id: number; name: string; type: string } | undefined
  return row ?? null
}

/**
 * Tests connectivity for a storage target.
 * Throws AppError(404) if target does not exist or is already deleted.
 */
export async function testStorageTargetConnection(id: number): Promise<TestResult> {
  const target = db
    .prepare('SELECT * FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(id) as StorageTargetResponse | undefined

  if (!target) {
    throw new AppError('Storage target not found', 404)
  }

  if (target.s3_access_key) target.s3_access_key = decryptSecret(target.s3_access_key)
  if (target.s3_secret_key) target.s3_secret_key = decryptSecret(target.s3_secret_key)
  if (target.sftp_private_key) target.sftp_private_key = decryptSecret(target.sftp_private_key)
  if (target.sftp_password) target.sftp_password = decryptSecret(target.sftp_password)

  return testConnection(target)
}

/**
 * Soft-deletes a storage target by setting deleted_at and status to inactive.
 * Secrets are preserved in the database.
 * Throws AppError(404) if target does not exist or is already deleted.
 */
export function deleteStorageTarget(id: number): void {
  const target = db
    .prepare('SELECT id FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(id) as { id: number } | undefined

  if (!target) {
    throw new AppError('Storage target not found', 404)
  }

  const now = new Date().toISOString()
  db.prepare('UPDATE storage_targets SET deleted_at = ?, status = ? WHERE id = ?').run(
    now,
    'inactive',
    id,
  )
}

/**
 * Updates a storage target and returns it with masked secrets.
 * - Type is immutable: rejected if provided and different
 * - Secret fields: blank/omitted → keep existing; provided → overwrite
 * - Name uniqueness enforced among non-deleted targets (excluding self)
 */
export function updateStorageTarget(
  id: number,
  rawBody: Record<string, unknown>,
): StorageTargetResponse {
  const body = parseOrThrow(storageTargetUpdateSchema, rawBody)
  const current = getRawStorageTargetRow(id)

  if (!current) {
    throw new AppError('Storage target not found', 404)
  }

  if (body.type && body.type !== current.type) {
    throw new AppError('Storage target type cannot be changed', 400, true, {
      type: ['Storage target type cannot be changed'],
    })
  }

  // Type-conditional validation: reject empty/blank required non-secret fields
  const requiredNonSecretFields: Record<string, string[]> = {
    s3: ['s3_endpoint', 's3_bucket'],
    local: ['local_path'],
    sftp: ['sftp_host', 'sftp_username', 'sftp_path'],
  }
  const currentType = current.type as 'local' | 's3' | 'sftp'
  const fieldsToCheck = requiredNonSecretFields[currentType]
  for (const field of fieldsToCheck) {
    if (field in body) {
      const val = (body as Record<string, unknown>)[field]
      if (val === undefined || val === null || typeof val !== 'string' || val.trim() === '') {
        throw new AppError('Validation failed', 400, true, {
          [field]: [`${field} must not be empty`],
        })
      }
    }
  }

  if (body.name && body.name !== current.name) {
    const existing = db
      .prepare('SELECT id FROM storage_targets WHERE name = ? AND deleted_at IS NULL AND id != ?')
      .get(body.name, id) as { id: number } | undefined
    if (existing) {
      throw new AppError('Storage target name must be unique', 400, true, {
        name: ['Storage target name must be unique'],
      })
    }
  }

  const now = new Date().toISOString()

  const setClauses: string[] = ['updated_at = ?']
  const values: unknown[] = [now]

  const nonSecretFields = [
    'name',
    'description',
    'status',
    'local_path',
    's3_endpoint',
    's3_region',
    's3_bucket',
    's3_path',
    'sftp_host',
    'sftp_port',
    'sftp_username',
    'sftp_path',
  ] as const

  const secretFields = [
    's3_access_key',
    's3_secret_key',
    'sftp_private_key',
    'sftp_password',
  ] as const

  for (const key of nonSecretFields) {
    if (key in body) {
      setClauses.push(`${key} = ?`)
      values.push((body as Record<string, unknown>)[key] ?? null)
    }
  }

  for (const key of secretFields) {
    const val = (body as Record<string, unknown>)[key]
    if (typeof val === 'string' && val.trim() !== '') {
      setClauses.push(`${key} = ?`)
      values.push(encryptSecret(val))
    }
  }

  values.push(id)

  db.prepare(`UPDATE storage_targets SET ${setClauses.join(', ')} WHERE id = ?`).run(...values)

  const row = getRawStorageTargetRow(id)
  if (!row) {
    throw new AppError('Failed to retrieve updated storage target', 500)
  }
  return getStorageTargetById(id)!
}
