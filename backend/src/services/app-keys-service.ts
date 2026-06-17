import crypto from 'node:crypto'
import { db } from './auth-service.js'
import { AppError } from '../utils/app-error.js'
import type { CreateAppKeyResponse } from '../types/index.js'

export function generateKey(): string {
  const randomHex = crypto.randomBytes(32).toString('hex')
  return `mw_${randomHex}`
}

export function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex')
}

export function createAppKey(appId: number, label: string): CreateAppKeyResponse {
  const app = db.prepare('SELECT id FROM apps WHERE id = ? AND deleted_at IS NULL').get(appId)
  if (!app) {
    throw new AppError('App not found', 404)
  }

  // Check label uniqueness among active keys per App
  const existingKey = db
    .prepare('SELECT id FROM app_keys WHERE app_id = ? AND label = ? AND revoked_at IS NULL')
    .get(appId, label)
  if (existingKey) {
    throw new AppError('Key label must be unique for this app', 400, true, {
      label: ['Key label must be unique for this app'],
    })
  }

  const rawKey = generateKey()
  const keyPrefix = rawKey.slice(0, 8)
  const keyHash = hashKey(rawKey)
  const now = new Date().toISOString()

  const result = db
    .prepare(
      `
    INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
    VALUES (?, ?, ?, ?, ?)
  `,
    )
    .run(appId, label, keyHash, keyPrefix, now)

  const id = result.lastInsertRowid as number

  return {
    id,
    label,
    key: rawKey,
    key_prefix: keyPrefix,
    created_at: now,
  }
}
