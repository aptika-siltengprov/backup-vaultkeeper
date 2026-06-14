import { describe, it, expect, beforeAll } from 'vitest'
import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

const testDbDir = path.resolve(process.cwd(), 'data')

describe('SQLite database', () => {
  beforeAll(async () => {
    await import('./app.js')
  })

  it('auth.db file exists in data directory', () => {
    const dbPath = path.join(testDbDir, 'auth.db')
    expect(fs.existsSync(dbPath)).toBe(true)
  })

  it('has core Better Auth tables', () => {
    const db = new Database(path.join(testDbDir, 'auth.db'))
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
