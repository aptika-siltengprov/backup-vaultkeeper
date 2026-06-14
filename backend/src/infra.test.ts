import { describe, it, expect, beforeAll } from 'vitest'
import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config/index.js'

const dbPath = path.isAbsolute(config.databasePath)
  ? config.databasePath
  : path.resolve(process.cwd(), config.databasePath)

describe('SQLite database', () => {
  beforeAll(async () => {
    await import('./app.js')
  })

  it('database file exists in configured path', () => {
    expect(fs.existsSync(dbPath)).toBe(true)
  })

  it('has core Better Auth tables', () => {
    const db = new Database(dbPath)
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((r: any) => r.name)
    db.close()

    expect(tables).toContain('user')
    expect(tables).toContain('session')
    expect(tables).toContain('account')
    expect(tables).toContain('verification')
  })
})
