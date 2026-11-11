import { initDatabase, runAuthMigrations } from '../db-init-service.js'
import { logger } from '../utils/logger.js'

async function main() {
  try {
    initDatabase()
    await runAuthMigrations()
    logger.info('Database migration completed successfully')
    process.exit(0)
  } catch (error) {
    logger.error('Database migration failed', error)
    process.exit(1)
  }
}

void main()
