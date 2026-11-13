import { initDatabase, runAuthMigrations } from '../db-init-service.js'
import { seedOwner } from '../services/auth-service.js'
import { seedProdMockData } from '../services/prod-seed-service.js'
import { logger } from '../utils/logger.js'

async function main() {
  try {
    initDatabase()
    await runAuthMigrations()
    await seedOwner()

    const noClean = process.argv.includes('--no-clean')
    const noUsers = process.argv.includes('--no-users')

    await seedProdMockData({
      clean: !noClean,
      seedUsers: !noUsers,
    })

    logger.info('Production mock database seeding completed successfully')
    process.exit(0)
  } catch (error) {
    logger.error('Production mock database seeding failed', error)
    process.exit(1)
  }
}

void main()
