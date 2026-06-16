import { db } from './auth-service.js'
import { logger } from '../utils/logger.js'

export function initDatabase(): void {
  try {
    logger.info('Initializing SQLite database schema...')

    // Enable foreign keys support
    db.exec('PRAGMA foreign_keys = ON;')

    // Create apps table
    db.exec(`
      CREATE TABLE IF NOT EXISTS apps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        url TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        logo_path TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `)

    // Create tags table
    db.exec(`
      CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL
      );
    `)

    // Create app_tags join table
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_tags (
        app_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (app_id, tag_id),
        FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );
    `)

    logger.info('SQLite database schema initialized successfully')
  } catch (error) {
    logger.error('Failed to initialize database schema', error)
    throw error
  }
}
