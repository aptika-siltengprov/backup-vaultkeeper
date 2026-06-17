import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { db } from './auth-service.js'
import { initDatabase } from './db-init-service.js'
import { createApp, updateApp, listApps, getAppById, deleteApp } from './apps-service.js'

describe('app_keys schema and soft delete migrations', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    db.prepare('DELETE FROM app_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM app_keys').run()
    db.prepare('DELETE FROM apps').run()
  })

  it('adds deleted_at column to apps table', () => {
    const columns = db.prepare('PRAGMA table_info(apps)').all() as { name: string; type: string }[]
    const deletedAtCol = columns.find((col) => col.name === 'deleted_at')

    expect(deletedAtCol).toBeDefined()
    expect(deletedAtCol!.type.toUpperCase()).toBe('TEXT')
  })

  it('creates app_keys table with all columns and constraints', () => {
    const columns = db.prepare('PRAGMA table_info(app_keys)').all() as {
      name: string
      type: string
      notnull: number
      pk: number
    }[]

    const expectedCols = [
      { name: 'id', type: 'INTEGER', notnull: 0, pk: 1 },
      { name: 'app_id', type: 'INTEGER', notnull: 1, pk: 0 },
      { name: 'label', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'key_hash', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'key_prefix', type: 'TEXT', notnull: 1, pk: 0 },
      { name: 'last_used_at', type: 'TEXT', notnull: 0, pk: 0 },
      { name: 'revoked_at', type: 'TEXT', notnull: 0, pk: 0 },
      { name: 'created_at', type: 'TEXT', notnull: 1, pk: 0 },
    ]

    for (const expected of expectedCols) {
      const col = columns.find((c) => c.name === expected.name)
      expect(col).toBeDefined()
      expect(col!.type.toUpperCase()).toBe(expected.type)
      expect(col!.notnull).toBe(expected.notnull)
      expect(col!.pk).toBe(expected.pk)
    }

    // Check unique constraint on key_hash (using index list)
    const indexList = db.prepare('PRAGMA index_list(app_keys)').all() as {
      name: string
      unique: number
      origin: string
    }[]

    // We expect a unique index on key_hash
    const hashIndex = indexList.find((idx) => idx.unique === 1)
    expect(hashIndex).toBeDefined()

    const indexInfo = db.prepare(`PRAGMA index_info(${hashIndex!.name})`).all() as {
      name: string
    }[]
    expect(indexInfo.some((info) => info.name === 'key_hash')).toBe(true)

    // Check foreign keys
    const fkList = db.prepare('PRAGMA foreign_key_list(app_keys)').all() as {
      table: string
      from: string
      to: string
      on_delete: string
    }[]

    const appFk = fkList.find((fk) => fk.table === 'apps')
    expect(appFk).toBeDefined()
    expect(appFk!.from).toBe('app_id')
    expect(appFk!.to).toBe('id')
    expect(appFk!.on_delete.toUpperCase()).toBe('CASCADE')
  })

  it('runs initDatabase idempotently without throwing', () => {
    expect(() => initDatabase()).not.toThrow()
  })

  it('filters out soft-deleted apps in listApps and getAppById', () => {
    const activeApp = createApp({
      name: 'Active App',
      url: 'http://localhost:3000',
      status: 'active' as const,
    })

    const deletedApp = createApp({
      name: 'Deleted App',
      url: 'http://localhost:3001',
      status: 'active' as const,
    })

    // Manually simulate a soft-delete
    db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      deletedApp.id,
    )

    const allApps = listApps()
    expect(allApps.map((a) => a.id)).toContain(activeApp.id)
    expect(allApps.map((a) => a.id)).not.toContain(deletedApp.id)

    expect(getAppById(activeApp.id)).not.toBeNull()
    expect(getAppById(deletedApp.id)).toBeNull()
  })

  it('allows name reuse of soft-deleted apps during createApp and updateApp', () => {
    const deletedApp = createApp({
      name: 'Reused Name',
      url: 'http://localhost:3000',
      status: 'active' as const,
    })

    // Manually simulate a soft-delete
    db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      deletedApp.id,
    )

    // Creating a new app with the same name should succeed
    let newApp: any
    expect(() => {
      newApp = createApp({
        name: 'Reused Name',
        url: 'http://localhost:3001',
        status: 'active' as const,
      })
    }).not.toThrow()

    expect(newApp).toBeDefined()
    expect(newApp.name).toBe('Reused Name')

    // Having another soft-deleted app name...
    const anotherDeleted = createApp({
      name: 'Update Reused Name',
      url: 'http://localhost:3000',
      status: 'active' as const,
    })
    db.prepare('UPDATE apps SET deleted_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      anotherDeleted.id,
    )

    // Updating existing app's name to the soft-deleted one should succeed
    const appToUpdate = createApp({
      name: 'Original Name',
      url: 'http://localhost:3002',
      status: 'active' as const,
    })

    expect(() => {
      updateApp(appToUpdate.id, {
        name: 'Update Reused Name',
        url: 'http://localhost:3002',
        status: 'active' as const,
      })
    }).not.toThrow()
  })

  it('performs soft delete and cascades key revocation', () => {
    const createdApp = createApp({
      name: 'Cascade Revocation App',
      url: 'http://localhost:3000',
      status: 'active' as const,
    })

    const insertKey = db.prepare(`
      INSERT INTO app_keys (app_id, label, key_hash, key_prefix, last_used_at, revoked_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)

    // Active key
    insertKey.run(
      createdApp.id,
      'Active Key',
      'hash1',
      'pref1',
      null,
      null,
      new Date().toISOString(),
    )

    // Already revoked key
    const oldRevokedTime = new Date(Date.now() - 10000).toISOString()
    insertKey.run(
      createdApp.id,
      'Revoked Key',
      'hash2',
      'pref2',
      null,
      oldRevokedTime,
      new Date().toISOString(),
    )

    deleteApp(createdApp.id)

    // The app should not be retrievable by getAppById
    expect(getAppById(createdApp.id)).toBeNull()

    // Query DB row directly to verify soft delete
    const appRow = db.prepare('SELECT * FROM apps WHERE id = ?').get(createdApp.id) as any
    expect(appRow).toBeDefined()
    expect(appRow.deleted_at).not.toBeNull()
    expect(new Date(appRow.deleted_at).getTime()).toBeGreaterThan(0)

    // Active key should be revoked with the same timestamp
    const activeKeyRow = db.prepare("SELECT * FROM app_keys WHERE key_hash = 'hash1'").get() as any
    expect(activeKeyRow.revoked_at).toBe(appRow.deleted_at)

    // Already revoked key should retain its original revoked_at timestamp
    const revokedKeyRow = db.prepare("SELECT * FROM app_keys WHERE key_hash = 'hash2'").get() as any
    expect(revokedKeyRow.revoked_at).toBe(oldRevokedTime)
  })
})
