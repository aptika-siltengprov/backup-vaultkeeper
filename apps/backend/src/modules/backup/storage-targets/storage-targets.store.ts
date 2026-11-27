import { db } from '../../../db.js'
import { config } from '../../../config/index.js'
import { encrypt, decrypt, isEncrypted } from '../../../utils/encryption.js'
import { AppError } from '../../../utils/app-error.js'
import { logger } from '../../../utils/logger.js'
import { parseOrThrow } from '../../../utils/validation.js'
import { sweepExpiredJobs } from '../jobs/backup-jobs-lifecycle.service.js'
import type { StorageTargetResponse } from './storage-targets.schemas.js'
import {
  storageTargetValidationSchema,
  storageTargetUpdateSchema,
} from './storage-targets.schemas.js'
import {
  applyTypeConditionalMasks,
  assertStorageTargetTypeEnabled,
} from './storage-targets.domain.js'
import { testConnection, type TestResult } from '../storage-drivers/index.js'

function encryptSecret(val: string | null | undefined): string | null {
  if (!val || typeof val !== 'string' || val.trim() === '') return null
  return encrypt(val, config.betterAuthSecret)
}

function decryptSecret(
  val: string | null | undefined,
  options?: { maskOnFailure?: boolean },
): string | null {
  if (!val || typeof val !== 'string' || val.trim() === '') return null
  if (isEncrypted(val)) {
    try {
      return decrypt(val, config.betterAuthSecret)
    } catch (err) {
      logger.error('Failed to decrypt storage target secret', {
        error: err instanceof Error ? err.message : String(err),
      })
      if (options?.maskOnFailure) {
        return '********'
      }
      throw new AppError('Failed to decrypt storage target credentials', 500)
    }
  }
  return val
}

function getRawStorageTargetRow(id: number): { id: number; name: string; type: string } | null {
  const row = db
    .prepare('SELECT id, name, type FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(id) as { id: number; name: string; type: string } | undefined
  return row ?? null
}

export function listStorageTargets(): StorageTargetResponse[] {
  return db
    .prepare(
      `
      SELECT 
        id, name, type, status, description, created_at, updated_at, deleted_at,
        s3_endpoint, s3_public_endpoint, s3_region, s3_bucket, s3_path, local_path,
        sftp_host, sftp_port, sftp_username, sftp_path
      FROM storage_targets
      WHERE deleted_at IS NULL
      ORDER BY created_at DESC
      `,
    )
    .all() as StorageTargetResponse[]
}

export function getStorageTargetById(id: number): StorageTargetResponse | null {
  const row = db
    .prepare(
      `
      SELECT 
        id, name, type, status, description, created_at, updated_at, deleted_at,
        s3_endpoint, s3_public_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path,
        local_path, sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_password, sftp_path
      FROM storage_targets
      WHERE id = ? AND deleted_at IS NULL
      `,
    )
    .get(id) as StorageTargetResponse | undefined

  if (!row) return null

  if (row.s3_access_key)
    row.s3_access_key = decryptSecret(row.s3_access_key, { maskOnFailure: true })
  if (row.s3_secret_key)
    row.s3_secret_key = decryptSecret(row.s3_secret_key, { maskOnFailure: true })
  if (row.sftp_private_key)
    row.sftp_private_key = decryptSecret(row.sftp_private_key, { maskOnFailure: true })
  if (row.sftp_password)
    row.sftp_password = decryptSecret(row.sftp_password, { maskOnFailure: true })

  return applyTypeConditionalMasks(row, row.type)
}

export function getStorageTargetWithSecrets(
  id: number,
  options?: { includeDeleted?: boolean },
): StorageTargetResponse {
  const deletedFilter = options?.includeDeleted ? '' : ' AND deleted_at IS NULL'
  const row = db
    .prepare(
      `
      SELECT 
        id, name, type, status, description, created_at, updated_at, deleted_at,
        s3_endpoint, s3_public_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path,
        local_path, sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_password, sftp_path
      FROM storage_targets
      WHERE id = ?${deletedFilter}
      `,
    )
    .get(id) as StorageTargetResponse | undefined

  if (!row) {
    throw new AppError('Storage target not found', 404)
  }

  if (row.s3_access_key)
    row.s3_access_key = decryptSecret(row.s3_access_key, { maskOnFailure: true })
  if (row.s3_secret_key)
    row.s3_secret_key = decryptSecret(row.s3_secret_key, { maskOnFailure: true })
  if (row.sftp_private_key)
    row.sftp_private_key = decryptSecret(row.sftp_private_key, { maskOnFailure: true })
  if (row.sftp_password)
    row.sftp_password = decryptSecret(row.sftp_password, { maskOnFailure: true })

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

export function createStorageTarget(body: Record<string, unknown>): StorageTargetResponse {
  const data = parseOrThrow(storageTargetValidationSchema, body)
  assertStorageTargetTypeEnabled(data.type)
  const now = new Date().toISOString()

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
      s3_endpoint, s3_public_endpoint, s3_region, s3_bucket, s3_access_key, s3_secret_key, s3_path,
      local_path, sftp_host, sftp_port, sftp_username, sftp_private_key, sftp_password, sftp_path
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const s3_endpoint = data.type === 's3' ? data.s3_endpoint : null
  const s3_public_endpoint = data.type === 's3' ? data.s3_public_endpoint || null : null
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
    s3_public_endpoint,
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
    s3_public_endpoint: s3_public_endpoint ?? null,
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

export async function testStorageTargetConnection(id: number): Promise<TestResult> {
  const target = db
    .prepare('SELECT * FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
    .get(id) as StorageTargetResponse | undefined

  if (!target) {
    throw new AppError('Storage target not found', 404)
  }

  assertStorageTargetTypeEnabled(target.type)

  if (target.s3_access_key) target.s3_access_key = decryptSecret(target.s3_access_key)
  if (target.s3_secret_key) target.s3_secret_key = decryptSecret(target.s3_secret_key)
  if (target.sftp_private_key) target.sftp_private_key = decryptSecret(target.sftp_private_key)
  if (target.sftp_password) target.sftp_password = decryptSecret(target.sftp_password)

  return testConnection(target)
}

export function deleteStorageTarget(id: number): void {
  sweepExpiredJobs()

  const now = new Date().toISOString()
  db.transaction(() => {
    const target = db
      .prepare('SELECT id FROM storage_targets WHERE id = ? AND deleted_at IS NULL')
      .get(id) as { id: number } | undefined

    if (!target) {
      throw new AppError('Storage target not found', 404)
    }

    const activeJob = db
      .prepare(
        `SELECT id FROM backup_jobs
         WHERE storage_target_id = ? AND status IN ('triggered', 'in_progress')
         LIMIT 1`,
      )
      .get(id) as { id: string } | undefined

    if (activeJob) {
      throw new AppError('Cannot delete storage target while active backup jobs are running', 409)
    }

    db.prepare('UPDATE storage_targets SET deleted_at = ?, status = ? WHERE id = ?').run(
      now,
      'inactive',
      id,
    )
    db.prepare(
      'UPDATE projects SET default_storage_target_id = NULL WHERE default_storage_target_id = ?',
    ).run(id)
  })()
}

export function updateStorageTarget(
  id: number,
  rawBody: Record<string, unknown>,
): StorageTargetResponse {
  const body = parseOrThrow(storageTargetUpdateSchema, rawBody)
  const current = getRawStorageTargetRow(id)

  if (!current) {
    throw new AppError('Storage target not found', 404)
  }

  assertStorageTargetTypeEnabled(current.type)

  if (body.type && body.type !== current.type) {
    throw new AppError('Storage target type cannot be changed', 400, true, {
      type: ['Storage target type cannot be changed'],
    })
  }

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
    's3_public_endpoint',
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
      const val = (body as Record<string, unknown>)[key]
      setClauses.push(`${key} = ?`)
      values.push(key === 's3_public_endpoint' && val === '' ? null : (val ?? null))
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

  return getStorageTargetById(id)!
}
