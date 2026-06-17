import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createAppKey, generateKey, hashKey } from './app-keys-service.js'
import { createApp } from './apps-service.js'
import { db } from './auth-service.js'
import { initDatabase } from './db-init-service.js'
import type { AppKeyRow } from '../types/index.js'

describe('app-keys-service', () => {
  describe('generateKey', () => {
    it('generates a key with the mw_ prefix followed by 64 hex characters (67 total)', () => {
      const key = generateKey()
      expect(key).toMatch(/^mw_[0-9a-f]{64}$/)
      expect(key).toHaveLength(67)
    })
  })

  describe('hashKey', () => {
    it('is a deterministic SHA-256 hash function', () => {
      const key = 'mw_testkey'
      const hash1 = hashKey(key)
      const hash2 = hashKey(key)

      expect(hash1).toBe(hash2)
      // SHA-256 of 'mw_testkey' is f491d093b2044e545e877a67ea54f7910b74ab9d4df3865fef873362a43c8094
      expect(hash1).toBe('f491d093b2044e545e877a67ea54f7910b74ab9d4df3865fef873362a43c8094')
    })

    it('produces different hashes for different keys', () => {
      const key1 = 'mw_keyone'
      const key2 = 'mw_keytwo'

      expect(hashKey(key1)).not.toBe(hashKey(key2))
    })
  })

  describe('createAppKey', () => {
    beforeAll(() => {
      initDatabase()
    })

    beforeEach(() => {
      db.prepare('DELETE FROM app_tags').run()
      db.prepare('DELETE FROM tags').run()
      db.prepare('DELETE FROM app_keys').run()
      db.prepare('DELETE FROM apps').run()
    })

    it('throws 404 AppError if the App does not exist', () => {
      expect(() => createAppKey(99999, 'Test Label')).toThrowError(
        expect.objectContaining({
          message: 'App not found',
          statusCode: 404,
        }),
      )
    })

    it('throws 404 AppError if the App is soft-deleted', () => {
      const app = createApp({
        name: 'Soft Deleted App',
        url: 'http://localhost:3000',
        status: 'active',
      })

      // Manually soft delete the app
      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        app.id,
      )

      expect(() => createAppKey(app.id, 'Test Label')).toThrowError(
        expect.objectContaining({
          message: 'App not found',
          statusCode: 404,
        }),
      )
    })

    it('throws 400 AppError if the label already exists as an active key for the same App', () => {
      const app = createApp({
        name: 'Uniqueness Test App',
        url: 'http://localhost:3000',
        status: 'active',
      })

      // Insert active key manually
      db.prepare(
        `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
        VALUES (?, 'Unique Label', 'somehash', 'somepref', ?)
      `,
      ).run(app.id, new Date().toISOString())

      expect(() => createAppKey(app.id, 'Unique Label')).toThrowError(
        expect.objectContaining({
          message: 'Key label must be unique for this app',
          statusCode: 400,
          fieldErrors: {
            label: ['Key label must be unique for this app'],
          },
        }),
      )
    })

    it('allows duplicate label for a different App', () => {
      const app1 = createApp({
        name: 'App One',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const app2 = createApp({
        name: 'App Two',
        url: 'http://localhost:3001',
        status: 'active',
      })

      db.prepare(
        `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, created_at)
        VALUES (?, 'Same Label', 'hash1', 'pref1', ?)
      `,
      ).run(app1.id, new Date().toISOString())

      // This should succeed (not throw) since it is a different App
      expect(() => createAppKey(app2.id, 'Same Label')).not.toThrow()
    })

    it('allows duplicate label if the pre-existing key with that label has been revoked', () => {
      const app = createApp({
        name: 'Revoked Label App',
        url: 'http://localhost:3000',
        status: 'active',
      })

      db.prepare(
        `
        INSERT INTO app_keys (app_id, label, key_hash, key_prefix, revoked_at, created_at)
        VALUES (?, 'Same Label', 'hash1', 'pref1', ?, ?)
      `,
      ).run(app.id, new Date().toISOString(), new Date().toISOString())

      // This should succeed (not throw) since the existing key is revoked
      expect(() => createAppKey(app.id, 'Same Label')).not.toThrow()
    })

    it('successfully creates app key, saves to DB, and returns raw key and metadata', () => {
      const app = createApp({
        name: 'Key Creation App',
        url: 'http://localhost:3000',
        status: 'active',
      })

      const result = createAppKey(app.id, 'My Key Label')

      // Check returned values
      expect(result.id).toBeTypeOf('number')
      expect(result.label).toBe('My Key Label')
      expect(result.key).toMatch(/^mw_[0-9a-f]{64}$/)
      expect(result.key_prefix).toBe(result.key.slice(0, 8))
      expect(result.created_at).toBeTypeOf('string')
      expect(() => new Date(result.created_at)).not.toThrow()

      // Check database state
      const dbRow = db.prepare('SELECT * FROM app_keys WHERE id = ?').get(result.id) as
        | AppKeyRow
        | undefined
      expect(dbRow).toBeDefined()
      expect(dbRow!.app_id).toBe(app.id)
      expect(dbRow!.label).toBe('My Key Label')
      expect(dbRow!.key_prefix).toBe(result.key_prefix)
      expect(dbRow!.key_hash).toBe(hashKey(result.key))
      expect(dbRow!.revoked_at).toBeNull()
      expect(dbRow!.last_used_at).toBeNull()
      expect(dbRow!.created_at).toBe(result.created_at)
    })

    it('never persists the raw key value in the database', () => {
      const app = createApp({
        name: 'No Raw Key Persist App',
        url: 'http://localhost:3000',
        status: 'active',
      })

      const result = createAppKey(app.id, 'My Key Label')

      const dbRow = db.prepare('SELECT * FROM app_keys WHERE id = ?').get(result.id) as
        | AppKeyRow
        | undefined
      expect(dbRow).toBeDefined()

      // Convert dbRow to string to do a raw search on all text in the row
      const rowString = JSON.stringify(dbRow)
      expect(rowString).not.toContain(result.key)
    })
  })
})
