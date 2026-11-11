import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { initDatabase, runAuthMigrations } from '../db-init-service.js'
import { seedOwner } from '../services/auth-service.js'

async function main() {
  try {
    logger.info('Dropping existing database tables and objects...')

    db.exec('PRAGMA foreign_keys = OFF;')

    // Fetch all user-defined tables, views, and indexes
    const tables = db
      .prepare(
        "SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%';",
      )
      .all() as Array<{ name: string; type: string }>

    for (const item of tables) {
      if (item.type === 'view') {
        db.exec(`DROP VIEW IF EXISTS "${item.name}";`)
      } else {
        db.exec(`DROP TABLE IF EXISTS "${item.name}";`)
      }
    }

    db.exec('PRAGMA foreign_keys = ON;')
    db.exec('VACUUM;')

    logger.info('Rebuilding database schema...')
    initDatabase()
    await runAuthMigrations()
    await seedOwner()

    logger.info('Database reset completed successfully')
    process.exit(0)
  } catch (error) {
    logger.error('Database reset failed', error)
    process.exit(1)
  }
}

void main()
