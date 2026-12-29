import { db } from '../../../db.js'
import { config } from '../../../config/index.js'
import { generateAgentKey, hashKey } from '../../../utils/crypto.js'
import { AppError } from '../../../utils/app-error.js'
import type {
  AgentKeyMetadataResponse,
  CreateAgentKeyInput,
  CreateAgentKeyResponse,
} from './agent-keys.schemas.js'

interface AgentKeyRow {
  id: number
  user_id: string
  label: string
  key_prefix: string
  project_ids_json: string | null
  rate_limit_max: number | null
  rate_limit_window_seconds: number | null
  expires_at: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface AgentKeyAuthContext {
  keyId: number
  userId: string
  userName: string | null
  userEmail: string | null
  label: string
  projectIds: number[] | null
  rateLimitMax: number | null
  rateLimitWindowSeconds: number | null
}

export type AgentKeyAuthResult =
  { status: 'valid'; context: AgentKeyAuthContext } | { status: 'invalid' }

function parseProjectIdsJson(raw: string | null): number[] | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((id): id is number => typeof id === 'number' && Number.isInteger(id))
    }
  } catch {
    return null
  }
  return null
}

function toMetadataResponse(row: AgentKeyRow): AgentKeyMetadataResponse {
  return {
    id: row.id,
    label: row.label,
    key_prefix: row.key_prefix,
    project_ids: parseProjectIdsJson(row.project_ids_json),
    rate_limit_max: row.rate_limit_max,
    rate_limit_window_seconds: row.rate_limit_window_seconds,
    expires_at: row.expires_at,
    last_used_at: row.last_used_at,
    revoked_at: row.revoked_at,
    created_at: row.created_at,
  }
}

function validateProjectIds(projectIds: number[] | undefined): number[] | null {
  if (!projectIds || projectIds.length === 0) return null
  const uniqueIds = [...new Set(projectIds)]
  const placeholders = uniqueIds.map(() => '?').join(', ')
  const rows = db
    .prepare(`SELECT id, archived_at FROM projects WHERE id IN (${placeholders})`)
    .all(...uniqueIds) as Array<{ id: number; archived_at: string | null }>

  if (rows.length !== uniqueIds.length) {
    throw new AppError('One or more selected projects were not found', 400, true, {
      projectIds: ['One or more selected projects were not found'],
    })
  }
  if (rows.some((r) => r.archived_at !== null)) {
    throw new AppError('Archived projects cannot be assigned to an agent key', 400, true, {
      projectIds: ['Archived projects cannot be assigned to an agent key'],
    })
  }
  return uniqueIds
}

export function createAgentKey(userId: string, input: CreateAgentKeyInput): CreateAgentKeyResponse {
  const normalizedProjectIds = validateProjectIds(input.projectIds)
  const projectIdsJson = normalizedProjectIds ? JSON.stringify(normalizedProjectIds) : null

  const rateLimitMax = input.rateLimitMax ?? null
  const rateLimitWindowSeconds =
    rateLimitMax !== null
      ? (input.rateLimitWindowSeconds ?? Math.floor(config.agentKeyRateLimitWindowMs / 1000))
      : null

  const now = new Date()
  const expiresAt =
    input.expiresAt !== undefined
      ? new Date(input.expiresAt).toISOString()
      : new Date(now.getTime() + (input.expiresInSeconds ?? 0) * 1000).toISOString()

  const rawKey = generateAgentKey()
  const keyPrefix = rawKey.slice(0, 10)
  const keyHash = hashKey(rawKey)
  const createdAt = now.toISOString()

  const id = db.transaction(() => {
    const existing = db
      .prepare('SELECT id FROM agent_keys WHERE user_id = ? AND label = ? AND revoked_at IS NULL')
      .get(userId, input.label)
    if (existing) {
      throw new AppError('Agent key label must be unique', 400, true, {
        label: ['Agent key label must be unique'],
      })
    }

    const result = db
      .prepare(
        `
      INSERT INTO agent_keys (
        user_id, label, key_hash, key_prefix, project_ids_json,
        rate_limit_max, rate_limit_window_seconds, expires_at, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      )
      .run(
        userId,
        input.label,
        keyHash,
        keyPrefix,
        projectIdsJson,
        rateLimitMax,
        rateLimitWindowSeconds,
        expiresAt,
        createdAt,
      )

    return result.lastInsertRowid as number
  })()

  return {
    id,
    label: input.label,
    key: rawKey,
    key_prefix: keyPrefix,
    project_ids: normalizedProjectIds,
    rate_limit_max: rateLimitMax,
    rate_limit_window_seconds: rateLimitWindowSeconds,
    expires_at: expiresAt,
    last_used_at: null,
    revoked_at: null,
    created_at: createdAt,
  }
}

export function listAgentKeysByUser(userId: string): AgentKeyMetadataResponse[] {
  const rows = db
    .prepare(
      `
    SELECT id, user_id, label, key_prefix, project_ids_json,
           rate_limit_max, rate_limit_window_seconds, expires_at,
           last_used_at, revoked_at, created_at
    FROM agent_keys
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC
  `,
    )
    .all(userId) as AgentKeyRow[]

  return rows.map(toMetadataResponse)
}

export function revokeAgentKey(keyId: number, userId: string): void {
  const row = db
    .prepare('SELECT id, revoked_at FROM agent_keys WHERE id = ? AND user_id = ?')
    .get(keyId, userId) as { id: number; revoked_at: string | null } | undefined

  if (!row) {
    throw new AppError('Agent key not found', 404)
  }

  if (row.revoked_at === null) {
    const now = new Date().toISOString()
    db.prepare('UPDATE agent_keys SET revoked_at = ? WHERE id = ?').run(now, keyId)
  }
}

export function authenticateAgentKey(rawKey: string): AgentKeyAuthResult {
  const keyHash = hashKey(rawKey)
  const row = db
    .prepare(
      `
    SELECT
      ak.id,
      ak.user_id,
      ak.label,
      ak.project_ids_json,
      ak.rate_limit_max,
      ak.rate_limit_window_seconds,
      ak.expires_at,
      u.name AS user_name,
      u.email AS user_email
    FROM agent_keys ak
    LEFT JOIN user u ON u.id = ak.user_id
    WHERE ak.key_hash = ? AND ak.revoked_at IS NULL
  `,
    )
    .get(keyHash) as
    | {
        id: number
        user_id: string
        label: string
        project_ids_json: string | null
        rate_limit_max: number | null
        rate_limit_window_seconds: number | null
        expires_at: string
        user_name: string | null
        user_email: string | null
      }
    | undefined

  if (!row) {
    return { status: 'invalid' }
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return { status: 'invalid' }
  }

  const now = new Date().toISOString()
  db.prepare('UPDATE agent_keys SET last_used_at = ? WHERE id = ?').run(now, row.id)

  return {
    status: 'valid',
    context: {
      keyId: row.id,
      userId: row.user_id,
      userName: row.user_name,
      userEmail: row.user_email,
      label: row.label,
      projectIds: parseProjectIdsJson(row.project_ids_json),
      rateLimitMax: row.rate_limit_max,
      rateLimitWindowSeconds: row.rate_limit_window_seconds,
    },
  }
}
