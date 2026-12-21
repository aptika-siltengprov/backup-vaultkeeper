import { config } from '../../config/index.js'
import { db } from '../../db.js'
import { AppError } from '../../utils/app-error.js'
import { decrypt, encrypt } from '../../utils/encryption.js'
import {
  GIT_CREDENTIAL_SECRET_MASK,
  isMaskedGitCredentialToken,
  type CreateGitCredentialInput,
  type DecryptedGitCredential,
  type GitCredentialRecord,
  type UpdateGitCredentialInput,
} from './git-credentials.schemas.js'

interface GitCredentialRow {
  id: number
  label: string
  username: string | null
  token_encrypted: string
  created_at: string
  updated_at: string
}

function mapRow(row: GitCredentialRow): GitCredentialRecord {
  return {
    id: row.id,
    label: row.label,
    username: row.username,
    has_token: true,
    token_masked: GIT_CREDENTIAL_SECRET_MASK,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  const code = (err as { code?: string }).code
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || err.message.includes('UNIQUE constraint failed')
}

export function listGitCredentials(): GitCredentialRecord[] {
  const rows = db
    .prepare(
      `
      SELECT id, label, username, token_encrypted, created_at, updated_at
      FROM git_credentials
      ORDER BY label ASC, id ASC
      `,
    )
    .all() as GitCredentialRow[]
  return rows.map(mapRow)
}

export function getGitCredentialById(id: number): GitCredentialRecord {
  const row = db
    .prepare(
      `
      SELECT id, label, username, token_encrypted, created_at, updated_at
      FROM git_credentials
      WHERE id = ?
      `,
    )
    .get(id) as GitCredentialRow | undefined

  if (!row) {
    throw new AppError('Git credential not found', 404)
  }
  return mapRow(row)
}

export function getDecryptedGitCredentialToken(id: number): DecryptedGitCredential {
  const row = db
    .prepare(
      `
      SELECT id, label, username, token_encrypted
      FROM git_credentials
      WHERE id = ?
      `,
    )
    .get(id) as Pick<GitCredentialRow, 'id' | 'label' | 'username' | 'token_encrypted'> | undefined

  if (!row) {
    throw new AppError('Git credential not found', 404)
  }

  return {
    id: row.id,
    label: row.label,
    username: row.username,
    token: decrypt(row.token_encrypted, config.betterAuthSecret),
  }
}

export function createGitCredential(input: CreateGitCredentialInput): GitCredentialRecord {
  const now = new Date().toISOString()
  const encryptedToken = encrypt(input.token, config.betterAuthSecret)

  try {
    const result = db
      .prepare(
        `
        INSERT INTO git_credentials (label, username, token_encrypted, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        `,
      )
      .run(input.label, input.username ?? null, encryptedToken, now, now)

    return getGitCredentialById(Number(result.lastInsertRowid))
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new AppError('A Git credential with that label already exists', 409)
    }
    throw err
  }
}

export function updateGitCredential(
  id: number,
  input: UpdateGitCredentialInput,
): GitCredentialRecord {
  const existing = db
    .prepare(
      `
      SELECT id, label, username, token_encrypted, created_at, updated_at
      FROM git_credentials
      WHERE id = ?
      `,
    )
    .get(id) as GitCredentialRow | undefined

  if (!existing) {
    throw new AppError('Git credential not found', 404)
  }

  const nextLabel = input.label ?? existing.label
  const nextUsername = input.username !== undefined ? input.username : existing.username
  const nextTokenEncrypted =
    input.token !== undefined && !isMaskedGitCredentialToken(input.token)
      ? encrypt(input.token, config.betterAuthSecret)
      : existing.token_encrypted
  const now = new Date().toISOString()

  try {
    db.prepare(
      `
      UPDATE git_credentials
      SET label = ?, username = ?, token_encrypted = ?, updated_at = ?
      WHERE id = ?
      `,
    ).run(nextLabel, nextUsername, nextTokenEncrypted, now, id)

    return getGitCredentialById(id)
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new AppError('A Git credential with that label already exists', 409)
    }
    throw err
  }
}

export function deleteGitCredential(id: number): void {
  const deleteTx = db.transaction((credentialId: number) => {
    const existing = db.prepare('SELECT id FROM git_credentials WHERE id = ?').get(credentialId) as
      { id: number } | undefined
    if (!existing) {
      throw new AppError('Git credential not found', 404)
    }

    const referencingTargets = db
      .prepare(
        `SELECT id, name FROM dependency_targets
         WHERE git_credential_id = ?
         ORDER BY name ASC, id ASC`,
      )
      .all(credentialId) as Array<{ id: number; name: string }>

    if (referencingTargets.length > 0) {
      const names = referencingTargets.map((t) => t.name).join(', ')
      throw new AppError(
        `Cannot delete Git credential because it is still used by dependency target(s): ${names}`,
        409,
      )
    }

    db.prepare('DELETE FROM git_credentials WHERE id = ?').run(credentialId)
  })

  deleteTx(id)
}
