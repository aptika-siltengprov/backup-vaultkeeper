import { seedOwner } from '../services/auth-service.js'
import { seedProdMockData } from '../services/prod-seed-service.js'
import { logger } from '../utils/logger.js'

async function main() {
  try {
    await seedOwner()
    if (process.argv.includes('--mock') || process.argv.includes('--prod')) {
      const noClean = process.argv.includes('--no-clean')
      const noUsers = process.argv.includes('--no-users')
      await seedProdMockData({
        clean: !noClean,
        seedUsers: !noUsers,
      })
    }
    logger.info('Database seed completed')
    process.exit(0)
  } catch (error) {
    logger.error('Database seed failed', error)
    process.exit(1)
  }
}

void main()
