import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { db } from '../db.js'
import { initDatabase } from '../db-init-service.js'
import {
  createApp,
  updateApp,
  deleteApp,
  listApps,
  listSchedulableApps,
  getAppById,
  listAllTags,
  getDecryptedTriggerToken,
  regenerateTriggerToken,
  validateAppInput,
} from './apps-service.js'

describe('apps-service', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    db.prepare('DELETE FROM app_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM apps').run()
    db.prepare('DELETE FROM storage_targets').run()

    // Ensure uploads directory exists and is clean
    const uploadsDir = path.resolve(process.cwd(), 'uploads/logos')
    if (fs.existsSync(uploadsDir)) {
      const files = fs.readdirSync(uploadsDir)
      for (const file of files) {
        if (file.startsWith('test-logo-')) {
          fs.unlinkSync(path.join(uploadsDir, file))
        }
      }
    } else {
      fs.mkdirSync(uploadsDir, { recursive: true })
    }
  })

  it('should have trigger_token_hash, trigger_token_encrypted, default_storage_target_id, and backup_schedule columns on the apps table', () => {
    const columns = db.prepare('PRAGMA table_info(apps)').all() as { name: string }[]
    const colNames = columns.map((col) => col.name)
    expect(colNames).toContain('trigger_token_hash')
    expect(colNames).toContain('trigger_token_encrypted')
    expect(colNames).toContain('default_storage_target_id')
    expect(colNames).toContain('backup_schedule')
    expect(colNames).toContain('verification_schedule')
  })

  describe('Backup Schedule Validation', () => {
    it('validateAppInput accepts a valid cron expression', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 2 * * *',
      })
      expect(result.data.backup_schedule).toBe('0 2 * * *')
    })

    it('validateAppInput accepts null backupSchedule', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: null,
      })
      expect(result.data.backup_schedule).toBeNull()
    })

    it('validateAppInput accepts undefined backupSchedule', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      expect(result.data.backup_schedule).toBeUndefined()
    })

    it('validateAppInput accepts empty string backupSchedule', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '',
      })
      expect(result.data.backup_schedule).toBe('')
    })

    it('validateAppInput rejects invalid cron expression with field error', () => {
      expect(() =>
        validateAppInput({
          name: 'Test App',
          url: 'http://localhost:3000',
          status: 'active',
          backup_schedule: 'invalid-cron',
        }),
      ).toThrow('Validation failed')
    })
  })

  describe('Backup Schedule CRUD', () => {
    it('createApp persists backup_schedule and returns it', () => {
      const app = createApp({
        name: 'Scheduled App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 2 * * *',
      })
      expect(app.backup_schedule).toBe('0 2 * * *')

      const found = getAppById(app.id)
      expect(found!.backup_schedule).toBe('0 2 * * *')
    })

    it('createApp defaults backup_schedule to null when not provided', () => {
      const app = createApp({
        name: 'No Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      expect(app.backup_schedule).toBeNull()
    })

    it('updateApp changes backup_schedule', () => {
      const app = createApp({
        name: 'Update Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 * * * *',
      })
      expect(app.backup_schedule).toBe('0 * * * *')

      const updated = updateApp(app.id, {
        name: 'Update Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 2 * * 0',
      })
      expect(updated.backup_schedule).toBe('0 2 * * 0')

      const found = getAppById(app.id)
      expect(found!.backup_schedule).toBe('0 2 * * 0')
    })

    it('updateApp clears backup_schedule when set to null', () => {
      const app = createApp({
        name: 'Clear Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 * * * *',
      })
      expect(app.backup_schedule).toBe('0 * * * *')

      const updated = updateApp(app.id, {
        name: 'Clear Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: null,
      })
      expect(updated.backup_schedule).toBeNull()
    })

    it('listApps includes backup_schedule', () => {
      createApp({
        name: 'List Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 2 * * *',
      })
      const apps = listApps()
      const found = apps.find((a) => a.name === 'List Schedule App')
      expect(found).toBeDefined()
      expect(found!.backup_schedule).toBe('0 2 * * *')
    })
  })

  describe('Verification Schedule Validation', () => {
    it('validateAppInput accepts a valid cron expression for verification_schedule', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 2 * * *',
      })
      expect(result.data.verification_schedule).toBe('0 2 * * *')
    })

    it('validateAppInput accepts null verificationSchedule', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: null,
      })
      expect(result.data.verification_schedule).toBeNull()
    })

    it('validateAppInput accepts undefined verificationSchedule', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      expect(result.data.verification_schedule).toBeUndefined()
    })

    it('validateAppInput accepts empty string verificationSchedule', () => {
      const result = validateAppInput({
        name: 'Test App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '',
      })
      expect(result.data.verification_schedule).toBe('')
    })

    it('validateAppInput rejects invalid cron expression for verification_schedule with field error', () => {
      expect(() =>
        validateAppInput({
          name: 'Test App',
          url: 'http://localhost:3000',
          status: 'active',
          verification_schedule: 'invalid-cron',
        }),
      ).toThrow('Validation failed')
    })
  })

  describe('Verification Schedule CRUD', () => {
    it('createApp persists verification_schedule and returns it', () => {
      const app = createApp({
        name: 'Scheduled Verification App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 2 * * *',
      })
      expect(app.verification_schedule).toBe('0 2 * * *')

      const found = getAppById(app.id)
      expect(found!.verification_schedule).toBe('0 2 * * *')
    })

    it('createApp defaults verification_schedule to null when not provided', () => {
      const app = createApp({
        name: 'No Verification Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
      })
      expect(app.verification_schedule).toBeNull()
    })

    it('updateApp changes verification_schedule', () => {
      const app = createApp({
        name: 'Update Verification App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 * * * *',
      })
      expect(app.verification_schedule).toBe('0 * * * *')

      const updated = updateApp(app.id, {
        name: 'Update Verification App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 2 * * 0',
      })
      expect(updated.verification_schedule).toBe('0 2 * * 0')

      const found = getAppById(app.id)
      expect(found!.verification_schedule).toBe('0 2 * * 0')
    })

    it('updateApp clears verification_schedule when set to null', () => {
      const app = createApp({
        name: 'Clear Verification App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 * * * *',
      })
      expect(app.verification_schedule).toBe('0 * * * *')

      const updated = updateApp(app.id, {
        name: 'Clear Verification App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: null,
      })
      expect(updated.verification_schedule).toBeNull()
    })

    it('listApps includes verification_schedule', () => {
      createApp({
        name: 'List Verification App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 2 * * *',
      })
      const apps = listApps()
      const found = apps.find((a) => a.name === 'List Verification App')
      expect(found).toBeDefined()
      expect(found!.verification_schedule).toBe('0 2 * * *')
    })
  })

  describe('Default Storage Target', () => {
    function insertTarget(name: string, status: 'active' | 'inactive', deleted: boolean): number {
      const now = new Date().toISOString()
      const deletedAt = deleted ? now : null
      const result = db
        .prepare(
          `
        INSERT INTO storage_targets (name, type, status, created_at, updated_at, deleted_at)
        VALUES (?, 'local', ?, ?, ?, ?)
      `,
        )
        .run(name, status, now, now, deletedAt)
      return result.lastInsertRowid as number
    }

    it('createApp and updateApp succeed with a valid active target ID', () => {
      const targetId = insertTarget('Target 1', 'active', false)
      const input = {
        name: 'App with Default Target',
        url: 'http://localhost:3000',
        status: 'active' as const,
        default_storage_target_id: targetId,
      }

      const created = createApp(input)
      expect(created.default_storage_target_id).toBe(targetId)
      expect(created.default_storage_target).toEqual({
        name: 'Target 1',
        status: 'active',
      })

      const updated = updateApp(created.id, {
        ...input,
        name: 'App with Default Target Updated',
      })
      expect(updated.default_storage_target_id).toBe(targetId)
      expect(updated.default_storage_target?.name).toBe('Target 1')
    })

    it('createApp and updateApp reject invalid target IDs with clear error', () => {
      const inactiveId = insertTarget('Inactive Target', 'inactive', false)
      const deletedId = insertTarget('Deleted Target', 'active', true)
      const nonexistentId = 999999

      const input = {
        name: 'Invalid Default Target App',
        url: 'http://localhost:3000',
        status: 'active' as const,
      }

      // Test creation validation
      expect(() => createApp({ ...input, default_storage_target_id: inactiveId })).toThrow()
      expect(() => createApp({ ...input, default_storage_target_id: deletedId })).toThrow()
      expect(() => createApp({ ...input, default_storage_target_id: nonexistentId })).toThrow()

      // Create a valid app first
      const app = createApp(input)

      // Test update validation
      expect(() => updateApp(app.id, { ...input, default_storage_target_id: inactiveId })).toThrow()
      expect(() => updateApp(app.id, { ...input, default_storage_target_id: deletedId })).toThrow()
      expect(() =>
        updateApp(app.id, { ...input, default_storage_target_id: nonexistentId }),
      ).toThrow()
    })

    it('allows default_storage_target_id to be null or cleared', () => {
      const targetId = insertTarget('Target 1', 'active', false)
      const input = {
        name: 'Null Target App',
        url: 'http://localhost:3000',
        status: 'active' as const,
        default_storage_target_id: targetId,
      }

      const created = createApp({ ...input, default_storage_target_id: null })
      expect(created.default_storage_target_id).toBeNull()
      expect(created.default_storage_target).toBeNull()

      const createdWithTarget = createApp({ ...input, name: 'Null Target App 2' })
      expect(createdWithTarget.default_storage_target_id).toBe(targetId)

      const cleared = updateApp(createdWithTarget.id, {
        ...input,
        name: 'Null Target App 2',
        default_storage_target_id: null,
      })
      expect(cleared.default_storage_target_id).toBeNull()
      expect(cleared.default_storage_target).toBeNull()
    })

    it('listApps and getAppById include joined default target details', () => {
      const targetId = insertTarget('Joined Target', 'active', false)
      const app = createApp({
        name: 'Joined App',
        url: 'http://localhost:3000',
        status: 'active' as const,
        default_storage_target_id: targetId,
      })

      const found = getAppById(app.id)
      expect(found).not.toBeNull()
      expect(found!.default_storage_target_id).toBe(targetId)
      expect(found!.default_storage_target).toEqual({
        name: 'Joined Target',
        status: 'active',
      })

      const list = listApps()
      const listedApp = list.find((a) => a.id === app.id)
      expect(listedApp).toBeDefined()
      expect(listedApp!.default_storage_target).toEqual({
        name: 'Joined Target',
        status: 'active',
      })
    })
  })

  it('listApps returns empty array when no apps exist', () => {
    const apps = listApps()
    expect(apps).toEqual([])
  })

  it('createApp inserts an app into the database and listApps returns it', () => {
    const input = {
      name: 'Test App',
      url: 'http://localhost:3000',
      description: 'A test application',
      status: 'active' as const,
      tags: ['test', 'service'],
    }

    const created = createApp(input)

    expect(created.id).toBeDefined()
    expect(created.name).toBe(input.name)
    expect(created.url).toBe(input.url)
    expect(created.description).toBe(input.description)
    expect(created.status).toBe(input.status)
    expect(created.tags).toEqual(expect.arrayContaining(['test', 'service']))
    expect(created.created_at).toBeDefined()
    expect(created.updated_at).toBeDefined()

    const allApps = listApps()
    expect(allApps).toHaveLength(1)
    expect(allApps[0].id).toBe(created.id)
    expect(allApps[0].tags).toEqual(expect.arrayContaining(['test', 'service']))
  })

  it('createApp throws error if name is not unique', () => {
    const input = {
      name: 'Duplicate App',
      url: 'http://localhost:3000',
      status: 'active' as const,
    }
    createApp(input)

    expect(() => createApp(input)).toThrow('App name must be unique')
  })

  it('getAppById returns the correct app and tags or null if not found', () => {
    const input = {
      name: 'Single App',
      url: 'http://localhost:3000',
      status: 'active' as const,
      tags: ['single'],
    }
    const created = createApp(input)

    const found = getAppById(created.id)
    expect(found).not.toBeNull()
    expect(found!.id).toBe(created.id)
    expect(found!.tags).toEqual(['single'])

    const notFound = getAppById(999999)
    expect(notFound).toBeNull()
  })

  it('updateApp updates fields and tag associations', () => {
    const created = createApp({
      name: 'Update App',
      url: 'http://localhost:3000',
      status: 'active' as const,
      tags: ['old-tag', 'keep-tag'],
    })

    const updated = updateApp(created.id, {
      name: 'New Name App',
      url: 'http://localhost:4000',
      description: 'New Description',
      status: 'inactive' as const,
      tags: ['keep-tag', 'new-tag'],
    })

    expect(updated.name).toBe('New Name App')
    expect(updated.url).toBe('http://localhost:4000')
    expect(updated.description).toBe('New Description')
    expect(updated.status).toBe('inactive')
    expect(updated.tags).toEqual(expect.arrayContaining(['keep-tag', 'new-tag']))
    expect(updated.tags).not.toContain('old-tag')

    // Verify DB state
    const found = getAppById(created.id)
    expect(found!.name).toBe('New Name App')
    expect(found!.tags).toEqual(expect.arrayContaining(['keep-tag', 'new-tag']))
  })

  it('updateApp unlinks old logo file when new logo is supplied', () => {
    const uploadsDir = path.resolve(process.cwd(), 'uploads/logos')

    // Create old logo dummy file
    const oldFileName = 'test-logo-old.png'
    const oldFilePath = path.join(uploadsDir, oldFileName)
    fs.writeFileSync(oldFilePath, 'old-logo-data')

    const created = createApp(
      {
        name: 'Logo App',
        url: 'http://localhost:3000',
        status: 'active' as const,
      },
      `uploads/logos/${oldFileName}`,
    )

    expect(created.logo_path).toBe(`uploads/logos/${oldFileName}`)
    expect(fs.existsSync(oldFilePath)).toBe(true)

    // Create new logo dummy file
    const newFileName = 'test-logo-new.png'
    const newFilePath = path.join(uploadsDir, newFileName)
    fs.writeFileSync(newFilePath, 'new-logo-data')

    const updated = updateApp(
      created.id,
      {
        name: 'Logo App',
        url: 'http://localhost:3000',
        status: 'active' as const,
      },
      `uploads/logos/${newFileName}`,
    )

    expect(updated.logo_path).toBe(`uploads/logos/${newFileName}`)
    // Old file should be deleted
    expect(fs.existsSync(oldFilePath)).toBe(false)
    // New file should exist
    expect(fs.existsSync(newFilePath)).toBe(true)

    // Clean up new file
    if (fs.existsSync(newFilePath)) {
      fs.unlinkSync(newFilePath)
    }
  })

  it('updateApp throws unique error if updated name is taken by other app', () => {
    createApp({
      name: 'App One',
      url: 'http://localhost:3000',
      status: 'active' as const,
    })
    const appTwo = createApp({
      name: 'App Two',
      url: 'http://localhost:3000',
      status: 'active' as const,
    })

    expect(() =>
      updateApp(appTwo.id, {
        name: 'App One',
        url: 'http://localhost:3000',
        status: 'active' as const,
      }),
    ).toThrow('App name must be unique')
  })

  it('deleteApp deletes the app and unlinks its logo file', () => {
    const uploadsDir = path.resolve(process.cwd(), 'uploads/logos')
    const logoFileName = 'test-logo-del.png'
    const logoFilePath = path.join(uploadsDir, logoFileName)
    fs.writeFileSync(logoFilePath, 'del-logo-data')

    const created = createApp(
      {
        name: 'Del App',
        url: 'http://localhost:3000',
        status: 'active' as const,
        tags: ['tag-del'],
      },
      `uploads/logos/${logoFileName}`,
    )

    expect(fs.existsSync(logoFilePath)).toBe(true)

    deleteApp(created.id)

    expect(getAppById(created.id)).toBeNull()
    expect(fs.existsSync(logoFilePath)).toBe(false)

    // Verify tag associations are NOT deleted
    const joinRows = db.prepare('SELECT * FROM app_tags WHERE app_id = ?').all(created.id)
    expect(joinRows).toHaveLength(1)
  })

  it('deleteApp transitions active backup jobs to rejected', async () => {
    // Create app and storage target
    const app = createApp({
      name: 'Delete With Jobs App',
      url: 'http://localhost:3000',
      status: 'active' as const,
    })

    const now = new Date().toISOString()
    const { lastInsertRowid: targetId } = db
      .prepare(
        `INSERT INTO storage_targets (name, type, status, created_at, updated_at, local_path)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run('Delete Test Target', 'local', 'active', now, now, '/tmp/test')

    // Create an active backup job
    const { createJob } = await import('./backup-jobs-service.js')
    const job = createJob({
      app_id: app.id,
      storage_target_id: Number(targetId),
      triggered_by: 'manual',
      status: 'triggered',
    })

    // Delete the app
    deleteApp(app.id)

    // Verify the job was transitioned to rejected
    const updatedJob = db.prepare('SELECT * FROM backup_jobs WHERE id = ?').get(job.id) as any
    expect(updatedJob).toBeDefined()
    expect(updatedJob.status).toBe('rejected')
    expect(updatedJob.error_message).toBe('App was deleted')
  })

  it('listAllTags returns all distinct tag names sorted alphabetically', () => {
    createApp({
      name: 'App A',
      url: 'http://localhost:3000',
      status: 'active' as const,
      tags: ['c-tag', 'a-tag'],
    })
    createApp({
      name: 'App B',
      url: 'http://localhost:3000',
      status: 'active' as const,
      tags: ['b-tag', 'a-tag'],
    })

    const tags = listAllTags()
    expect(tags).toEqual(['a-tag', 'b-tag', 'c-tag'])
  })

  describe('Trigger Token Lifecycle', () => {
    it('createApp generates a prefixed trigger token, stores hash + encrypted value, and returns the plain token', () => {
      const app = createApp({
        name: 'Trigger Test App',
        url: 'http://localhost:3000',
        status: 'active' as const,
      })

      expect(app.trigger_token).toBeDefined()
      expect(app.trigger_token).toMatch(/^tr_[0-9a-f]{32}$/)

      // Verify DB storage
      const dbRow = db
        .prepare('SELECT trigger_token_hash, trigger_token_encrypted FROM apps WHERE id = ?')
        .get(app.id) as {
        trigger_token_hash: string | null
        trigger_token_encrypted: string | null
      }
      expect(dbRow.trigger_token_hash).not.toBeNull()
      expect(dbRow.trigger_token_encrypted).not.toBeNull()
      expect(dbRow.trigger_token_hash).not.toBe(app.trigger_token)
      expect(dbRow.trigger_token_encrypted).not.toBe(app.trigger_token)
    })

    it('getDecryptedTriggerToken returns the correct plain token', () => {
      const app = createApp({
        name: 'Decryption App',
        url: 'http://localhost:3000',
        status: 'active' as const,
      })

      const plainToken = app.trigger_token
      const decrypted = getDecryptedTriggerToken(app.id)
      expect(decrypted).toBe(plainToken)

      expect(getDecryptedTriggerToken(999999)).toBeNull()
    })

    it('regenerateTriggerToken replaces the old token and returns the new plain token', () => {
      const app = createApp({
        name: 'Regen App',
        url: 'http://localhost:3000',
        status: 'active' as const,
      })

      const originalToken = app.trigger_token
      expect(getDecryptedTriggerToken(app.id)).toBe(originalToken)

      const result = regenerateTriggerToken(app.id)
      const newToken = result.trigger_token

      expect(newToken).toBeDefined()
      expect(newToken).toMatch(/^tr_[0-9a-f]{32}$/)
      expect(newToken).not.toBe(originalToken)

      // Old token should no longer work decrypting from DB
      expect(getDecryptedTriggerToken(app.id)).not.toBe(originalToken)
      // New token should work
      expect(getDecryptedTriggerToken(app.id)).toBe(newToken)
    })

    it('soft-deleting an App nulls out both trigger token columns', () => {
      const app = createApp({
        name: 'Soft Delete Token App',
        url: 'http://localhost:3000',
        status: 'active' as const,
      })

      deleteApp(app.id)

      const dbRow = db
        .prepare('SELECT trigger_token_hash, trigger_token_encrypted FROM apps WHERE id = ?')
        .get(app.id) as {
        trigger_token_hash: string | null
        trigger_token_encrypted: string | null
      }
      expect(dbRow.trigger_token_hash).toBeNull()
      expect(dbRow.trigger_token_encrypted).toBeNull()
    })
  })

  describe('listSchedulableApps', () => {
    beforeEach(() => {
      db.prepare('DELETE FROM app_tags').run()
      db.prepare('DELETE FROM tags').run()
      db.prepare('DELETE FROM apps').run()
    })

    it('returns app with backup_schedule', () => {
      createApp({
        name: 'Sched App',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 2 * * *',
      })

      const apps = listSchedulableApps()
      expect(apps).toHaveLength(1)
      expect(apps[0].backup_schedule).toBe('0 2 * * *')
    })

    it('returns app with verification_schedule', () => {
      createApp({
        name: 'Verif App',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 3 * * *',
      })

      const apps = listSchedulableApps()
      expect(apps).toHaveLength(1)
      expect(apps[0].verification_schedule).toBe('0 3 * * *')
    })

    it('excludes app with both schedules null', () => {
      createApp({
        name: 'No Schedule App',
        url: 'http://localhost:3000',
        status: 'active',
      })

      const apps = listSchedulableApps()
      expect(apps).toHaveLength(0)
    })

    it('excludes soft-deleted app even with schedule', () => {
      const app = createApp({
        name: 'Delete Me',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 2 * * *',
      })

      deleteApp(app.id)

      const apps = listSchedulableApps()
      expect(apps).toHaveLength(0)
    })

    it('returns both apps when both have schedules', () => {
      createApp({
        name: 'App One',
        url: 'http://localhost:3000',
        status: 'active',
        backup_schedule: '0 2 * * *',
      })
      createApp({
        name: 'App Two',
        url: 'http://localhost:3000',
        status: 'active',
        verification_schedule: '0 3 * * *',
      })

      const apps = listSchedulableApps()
      expect(apps).toHaveLength(2)
    })

    it('excludes inactive apps even with schedule', () => {
      createApp({
        name: 'Inactive App',
        url: 'http://localhost:3000',
        status: 'inactive',
        backup_schedule: '0 2 * * *',
      })

      const apps = listSchedulableApps()
      expect(apps).toHaveLength(0)
    })
  })
})
