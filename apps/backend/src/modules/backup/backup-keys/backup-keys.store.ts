import { db } from '../../../db.js'
import { generateKey, hashKey } from '../../../utils/crypto.js'
import { AppError } from '../../../utils/app-error.js'
import type {
  BackupKeyMetadataResponse,
  CreateBackupKeyResponse,
  GlobalBackupKeyResponse,
} from './backup-keys.schemas.js'

function assertProjectExists(projectId: number): { id: number; archived_at: string | null } {
  const project = db.prepare('SELECT id, archived_at FROM projects WHERE id = ?').get(projectId) as
    { id: number; archived_at: string | null } | undefined
  if (!project) {
    throw new AppError('Project not found', 404)
  }
  return project
}

function assertProjectModifiable(projectId: number): void {
  const project = assertProjectExists(projectId)
  if (project.archived_at !== null) {
    throw new AppError('Cannot modify an archived project until it is restored', 400)
  }
}

export function createBackupKey(projectId: number, label: string): CreateBackupKeyResponse {
  assertProjectModifiable(projectId)

  const rawKey = generateKey()
  const keyPrefix = rawKey.slice(0, 8)
  const keyHash = hashKey(rawKey)
  const now = new Date().toISOString()

  const id = db.transaction(() => {
    const existing = db
      .prepare(
        'SELECT id FROM backup_keys WHERE project_id = ? AND label = ? AND revoked_at IS NULL',
      )
      .get(projectId, label)
    if (existing) {
      throw new AppError('Key label must be unique for this project', 400, true, {
        label: ['Key label must be unique for this project'],
      })
    }

    const result = db
      .prepare(
        `
      INSERT INTO backup_keys (project_id, label, key_hash, key_prefix, created_at)
      VALUES (?, ?, ?, ?, ?)
    `,
      )
      .run(projectId, label, keyHash, keyPrefix, now)

    return result.lastInsertRowid as number
  })()

  return {
    id,
    project_id: projectId,
    label,
    key: rawKey,
    key_prefix: keyPrefix,
    created_at: now,
  }
}

export function listBackupKeysByProject(projectId: number): BackupKeyMetadataResponse[] {
  assertProjectExists(projectId)

  return db
    .prepare(
      `
    SELECT id, project_id, label, key_prefix, last_used_at, revoked_at, created_at
    FROM backup_keys
    WHERE project_id = ?
    ORDER BY created_at DESC
  `,
    )
    .all(projectId) as BackupKeyMetadataResponse[]
}

export function listAllBackupKeys(): GlobalBackupKeyResponse[] {
  return db
    .prepare(
      `
    SELECT bk.id, bk.project_id, bk.label, bk.key_prefix, bk.last_used_at, bk.revoked_at, bk.created_at,
           p.name as project_name, p.key as project_key
    FROM backup_keys bk
    INNER JOIN projects p ON bk.project_id = p.id
    WHERE p.archived_at IS NULL
    ORDER BY bk.created_at DESC
  `,
    )
    .all() as GlobalBackupKeyResponse[]
}

export function revokeBackupKey(keyId: number, projectId: number): void {
  assertProjectModifiable(projectId)

  const key = db
    .prepare('SELECT id FROM backup_keys WHERE id = ? AND project_id = ?')
    .get(keyId, projectId) as { id: number } | undefined
  if (!key) {
    throw new AppError('Key not found', 404)
  }

  const now = new Date().toISOString()
  db.prepare('UPDATE backup_keys SET revoked_at = ? WHERE id = ?').run(now, keyId)
}

export type BackupKeyAuthResult =
  { status: 'valid'; projectId: number } | { status: 'archived' } | { status: 'invalid' }

export function authenticateBackupKey(rawKey: string): BackupKeyAuthResult {
  const keyHash = hashKey(rawKey)
  const row = db
    .prepare(
      `
    SELECT bk.id, bk.project_id, p.archived_at
    FROM backup_keys bk
    INNER JOIN projects p ON bk.project_id = p.id
    WHERE bk.key_hash = ? AND bk.revoked_at IS NULL
  `,
    )
    .get(keyHash) as { id: number; project_id: number; archived_at: string | null } | undefined

  if (!row) {
    return { status: 'invalid' }
  }

  if (row.archived_at !== null) {
    return { status: 'archived' }
  }

  const now = new Date().toISOString()
  db.prepare('UPDATE backup_keys SET last_used_at = ? WHERE id = ?').run(now, row.id)

  return { status: 'valid', projectId: row.project_id }
}
