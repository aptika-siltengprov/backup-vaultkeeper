import { db } from '../db.js'
import type { StorageTargetResponse } from '../types/index.js'
import { AppError } from '../utils/app-error.js'
import { storageTargetValidationSchema } from '../types/storage-targets-schemas.js'
import type { StorageTargetValidationInput } from '../types/storage-targets-schemas.js'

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
        s3_path,
        local_path,
        sftp_host,
        sftp_port,
        sftp_username,
        sftp_path
      FROM storage_targets
      WHERE id = ? AND deleted_at IS NULL
      `,
    )
    .get(id) as StorageTargetResponse | undefined

  return row || null
}

/**
 * Validates request payload for creating/updating a storage target.
 */
export function validateStorageTargetInput(
  body: Record<string, unknown>,
): StorageTargetValidationInput {
  const parseResult = storageTargetValidationSchema.safeParse(body)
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

  return parseResult.data
}

/**
 * Creates a new storage target and returns it with secret fields omitted.
 */
export function createStorageTarget(data: StorageTargetValidationInput): StorageTargetResponse {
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
      name, type, status, description, local_path, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  const result = stmt.run(
    data.name,
    data.type,
    data.status || 'active',
    data.description || null,
    data.local_path || null,
    now,
    now,
  )

  const targetId = result.lastInsertRowid as number
  return getStorageTargetById(targetId)!
}
