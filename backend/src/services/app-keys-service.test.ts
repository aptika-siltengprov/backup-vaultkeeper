import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  createAppKey,
  generateKey,
  hashKey,
  listKeysByApp,
  listAllKeys,
  revokeKey,
  revokeAllKeysForApp,
  authenticateAppKey,
} from './app-keys-service.js'
import { createApp } from './apps-service.js'
import { db } from '../db.js'
import { initDatabase } from '../db-init-service.js'

describe('app-keys-service', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    db.prepare('DELETE FROM app_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM app_keys').run()
    db.prepare('DELETE FROM apps').run()
  })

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
        | {
            app_id: number
            label: string
            key_prefix: string
            key_hash: string
            revoked_at: string | null
            last_used_at: string | null
            created_at: string
          }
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
        | {
            app_id: number
            label: string
            key_prefix: string
            key_hash: string
            revoked_at: string | null
            last_used_at: string | null
            created_at: string
          }
        | undefined
      expect(dbRow).toBeDefined()

      // Convert dbRow to string to do a raw search on all text in the row
      const rowString = JSON.stringify(dbRow)
      expect(rowString).not.toContain(result.key)
    })
  })

  describe('listKeysByApp', () => {
    it('throws 404 AppError if the App does not exist', () => {
      expect(() => listKeysByApp(99999)).toThrowError(
        expect.objectContaining({
          message: 'App not found',
          statusCode: 404,
        }),
      )
    })

    it('throws 404 AppError if the App is soft-deleted', () => {
      const app = createApp({
        name: 'Soft Deleted App for List',
        url: 'http://localhost:3000',
        status: 'active',
      })
      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        app.id,
      )

      expect(() => listKeysByApp(app.id)).toThrowError(
        expect.objectContaining({
          message: 'App not found',
          statusCode: 404,
        }),
      )
    })

    it('returns all keys for a given App metadata only ordered by created_at desc', () => {
      const app = createApp({
        name: 'Keys List App',
        url: 'http://localhost:3000',
        status: 'active',
      })

      const key1 = createAppKey(app.id, 'Key One')
      db.prepare("UPDATE app_keys SET created_at = '2026-06-17T10:00:00.000Z' WHERE id = ?").run(
        key1.id,
      )

      const key2 = createAppKey(app.id, 'Key Two')
      db.prepare("UPDATE app_keys SET created_at = '2026-06-17T11:00:00.000Z' WHERE id = ?").run(
        key2.id,
      )

      const keys = listKeysByApp(app.id)

      expect(keys).toHaveLength(2)
      expect(keys[0].id).toBe(key2.id)
      expect(keys[0].label).toBe('Key Two')
      expect(keys[0].key_prefix).toBe(key2.key_prefix)
      expect(keys[0]).not.toHaveProperty('key')
      expect(keys[0]).not.toHaveProperty('key_hash')

      expect(keys[1].id).toBe(key1.id)
      expect(keys[1].label).toBe('Key One')
    })
  })

  describe('listAllKeys', () => {
    it('returns all keys for active apps, joined with app name, ignoring soft-deleted apps', () => {
      const app1 = createApp({
        name: 'Active App One',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const app2 = createApp({
        name: 'Active App Two',
        url: 'http://localhost:3001',
        status: 'active',
      })
      const deletedApp = createApp({
        name: 'Deleted App for Keys',
        url: 'http://localhost:3002',
        status: 'active',
      })

      const key1 = createAppKey(app1.id, 'Key 1')
      db.prepare("UPDATE app_keys SET created_at = '2026-06-17T10:00:00.000Z' WHERE id = ?").run(
        key1.id,
      )

      const key2 = createAppKey(app2.id, 'Key 2')
      db.prepare("UPDATE app_keys SET created_at = '2026-06-17T11:00:00.000Z' WHERE id = ?").run(
        key2.id,
      )

      const key3 = createAppKey(deletedApp.id, 'Key 3')
      db.prepare("UPDATE app_keys SET created_at = '2026-06-17T12:00:00.000Z' WHERE id = ?").run(
        key3.id,
      )

      // Manually soft delete the deletedApp
      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        deletedApp.id,
      )

      const keys = listAllKeys()

      expect(keys).toHaveLength(2)

      expect(keys[0].id).toBe(key2.id)
      expect(keys[0].label).toBe('Key 2')
      expect(keys[0].app_id).toBe(app2.id)
      expect(keys[0].app_name).toBe('Active App Two')
      expect(keys[0]).not.toHaveProperty('key')
      expect(keys[0]).not.toHaveProperty('key_hash')

      expect(keys[1].id).toBe(key1.id)
      expect(keys[1].label).toBe('Key 1')
      expect(keys[1].app_id).toBe(app1.id)
      expect(keys[1].app_name).toBe('Active App One')
    })
  })

  describe('revokeKey', () => {
    it('throws 404 AppError if the key does not exist', () => {
      const app = createApp({
        name: 'Revocation App NotFound',
        url: 'http://localhost:3000',
        status: 'active',
      })
      expect(() => revokeKey(99999, app.id)).toThrowError(
        expect.objectContaining({
          message: 'Key not found',
          statusCode: 404,
        }),
      )
    })

    it('throws 404 AppError if the app does not exist', () => {
      expect(() => revokeKey(1, 99999)).toThrowError(
        expect.objectContaining({
          message: 'App not found',
          statusCode: 404,
        }),
      )
    })

    it('throws 404 AppError if the key belongs to a different app', () => {
      const app1 = createApp({
        name: 'Revocation App Owner',
        url: 'http://localhost:3001',
        status: 'active',
      })
      const app2 = createApp({
        name: 'Revocation App Other',
        url: 'http://localhost:3002',
        status: 'active',
      })
      const key = createAppKey(app1.id, 'App1 Key')

      expect(() => revokeKey(key.id, app2.id)).toThrowError(
        expect.objectContaining({
          message: 'Key not found',
          statusCode: 404,
        }),
      )
    })

    it('sets revoked_at timestamp on the key and is idempotent', () => {
      const app = createApp({
        name: 'Revocation App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(app.id, 'My Revocable Key')

      const initialDbRow = db
        .prepare('SELECT revoked_at FROM app_keys WHERE id = ?')
        .get(key.id) as { revoked_at: string | null }
      expect(initialDbRow.revoked_at).toBeNull()

      revokeKey(key.id, app.id)

      const dbRow1 = db.prepare('SELECT revoked_at FROM app_keys WHERE id = ?').get(key.id) as {
        revoked_at: string | null
      }
      expect(dbRow1.revoked_at).not.toBeNull()
      expect(() => new Date(dbRow1.revoked_at!)).not.toThrow()

      // Set to a specific past date to verify subsequent call is idempotent and preserves the original timestamp
      const pastDate = '2026-06-17T10:00:00.000Z'
      db.prepare('UPDATE app_keys SET revoked_at = ? WHERE id = ?').run(pastDate, key.id)

      expect(() => revokeKey(key.id, app.id)).not.toThrow()

      const dbRow2 = db.prepare('SELECT revoked_at FROM app_keys WHERE id = ?').get(key.id) as {
        revoked_at: string | null
      }
      expect(dbRow2.revoked_at).toBe(pastDate)
    })
  })

  describe('revokeAllKeysForApp', () => {
    it('revokes all active keys for the given app with the provided timestamp', () => {
      const app = createApp({
        name: 'RevokeAll App',
        url: 'http://localhost:3100',
        status: 'active',
      })
      const key1 = createAppKey(app.id, 'Key One')
      const key2 = createAppKey(app.id, 'Key Two')

      const timestamp = '2025-06-01T12:00:00.000Z'
      revokeAllKeysForApp(app.id, timestamp)

      const row1 = db.prepare('SELECT revoked_at FROM app_keys WHERE id = ?').get(key1.id) as {
        revoked_at: string | null
      }
      const row2 = db.prepare('SELECT revoked_at FROM app_keys WHERE id = ?').get(key2.id) as {
        revoked_at: string | null
      }
      expect(row1.revoked_at).toBe(timestamp)
      expect(row2.revoked_at).toBe(timestamp)
    })

    it('does not overwrite already-revoked keys', () => {
      const app = createApp({
        name: 'RevokeAll Preserve',
        url: 'http://localhost:3101',
        status: 'active',
      })
      const activeKey = createAppKey(app.id, 'Active Key')
      const revokedKey = createAppKey(app.id, 'Already Revoked')

      // Revoke one key first with a past date
      const pastDate = '2025-01-01T00:00:00.000Z'
      db.prepare('UPDATE app_keys SET revoked_at = ? WHERE id = ?').run(pastDate, revokedKey.id)

      const cascadeTimestamp = '2025-06-01T12:00:00.000Z'
      revokeAllKeysForApp(app.id, cascadeTimestamp)

      const activeRow = db
        .prepare('SELECT revoked_at FROM app_keys WHERE id = ?')
        .get(activeKey.id) as {
        revoked_at: string | null
      }
      const revokedRow = db
        .prepare('SELECT revoked_at FROM app_keys WHERE id = ?')
        .get(revokedKey.id) as {
        revoked_at: string | null
      }
      expect(activeRow.revoked_at).toBe(cascadeTimestamp)
      expect(revokedRow.revoked_at).toBe(pastDate)
    })

    it('does nothing when the app has no keys', () => {
      const app = createApp({
        name: 'RevokeAll Empty',
        url: 'http://localhost:3102',
        status: 'active',
      })
      expect(() => revokeAllKeysForApp(app.id, '2025-06-01T12:00:00.000Z')).not.toThrow()
    })
  })

  describe('authenticateAppKey', () => {
    it('returns { appId } for a valid key belonging to an active app', () => {
      const app = createApp({
        name: 'Auth Valid App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(app.id, 'Valid Auth Key')

      const result = authenticateAppKey(key.key)

      expect(result).toEqual({ appId: app.id })
    })

    it('updates last_used_at on successful authentication', () => {
      const app = createApp({
        name: 'Auth LastUsed App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(app.id, 'LastUsed Auth Key')

      const before = db.prepare('SELECT last_used_at FROM app_keys WHERE id = ?').get(key.id) as {
        last_used_at: string | null
      }
      expect(before.last_used_at).toBeNull()

      authenticateAppKey(key.key)

      const after = db.prepare('SELECT last_used_at FROM app_keys WHERE id = ?').get(key.id) as {
        last_used_at: string | null
      }
      expect(after.last_used_at).not.toBeNull()
      expect(() => new Date(after.last_used_at!)).not.toThrow()
    })

    it('returns null when the key hash does not match any row', () => {
      const result = authenticateAppKey('mw_nonexistentkeyhash12345678901234567890')

      expect(result).toBeNull()
    })

    it('returns null when the key has been revoked', () => {
      const app = createApp({
        name: 'Auth Revoked App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(app.id, 'Revoked Auth Key')

      db.prepare('UPDATE app_keys SET revoked_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        key.id,
      )

      const result = authenticateAppKey(key.key)

      expect(result).toBeNull()
    })

    it('returns null when the associated app is inactive', () => {
      const app = createApp({
        name: 'Auth Inactive App',
        url: 'http://localhost:3000',
        status: 'inactive',
      })
      const key = createAppKey(app.id, 'Inactive Auth Key')

      const result = authenticateAppKey(key.key)

      expect(result).toBeNull()
    })

    it('returns null when the associated app is soft-deleted', () => {
      const app = createApp({
        name: 'Auth Deleted App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      const key = createAppKey(app.id, 'Deleted Auth Key')

      db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        app.id,
      )

      const result = authenticateAppKey(key.key)

      expect(result).toBeNull()
    })
  })
})
