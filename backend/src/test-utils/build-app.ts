import { vi } from 'vitest'
import Database from 'better-sqlite3'
import path from 'node:path'
import { config } from '../config/index.js'

const dbPath = path.isAbsolute(config.databasePath)
  ? config.databasePath
  : path.resolve(process.cwd(), config.databasePath)

/**
 * Builds a fresh instance of the Express app, optionally setting the auth mode.
 * Resets the Vitest module registry to ensure configurations/handlers are re-evaluated.
 */
export async function buildApp(mode?: 'password' | 'full') {
  if (mode) {
    process.env.AUTH_MODE = mode
  }
  vi.resetModules()
  const { app } = await import('../app.js')
  return app
}

/**
 * Queries a user from the test database by email.
 */
export function queryUser(email: string) {
  const db = new Database(dbPath)
  try {
    return db.prepare('SELECT id, email, name FROM user WHERE email = ?').get(email) as
      | { id: string; email: string; name: string }
      | undefined
  } finally {
    db.close()
  }
}

/**
 * Queries the count of users matching a given email in the test database.
 */
export function queryUserCount(email: string): number {
  const db = new Database(dbPath)
  try {
    const result = db.prepare('SELECT COUNT(*) as cnt FROM user WHERE email = ?').get(email) as {
      cnt: number
    }
    return result.cnt
  } finally {
    db.close()
  }
}
