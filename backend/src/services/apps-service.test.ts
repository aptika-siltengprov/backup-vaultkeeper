import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { db } from './auth-service.js'
import { initDatabase } from './db-init-service.js'
import {
  createApp,
  updateApp,
  deleteApp,
  listApps,
  getAppById,
  listAllTags,
} from './apps-service.js'

describe('apps-service', () => {
  beforeAll(() => {
    initDatabase()
  })

  beforeEach(() => {
    db.prepare('DELETE FROM app_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM apps').run()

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
      { filename: oldFileName } as unknown as Express.Multer.File,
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
      { filename: newFileName } as unknown as Express.Multer.File,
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
      { filename: logoFileName } as unknown as Express.Multer.File,
    )

    expect(fs.existsSync(logoFilePath)).toBe(true)

    deleteApp(created.id)

    expect(getAppById(created.id)).toBeNull()
    expect(fs.existsSync(logoFilePath)).toBe(false)

    // Verify tag associations are NOT deleted
    const joinRows = db.prepare('SELECT * FROM app_tags WHERE app_id = ?').all(created.id)
    expect(joinRows).toHaveLength(1)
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
})
