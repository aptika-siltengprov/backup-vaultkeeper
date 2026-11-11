import { seedOwner } from '../services/auth-service.js'
import { logger } from '../utils/logger.js'

async function main() {
  try {
    await seedOwner()
    logger.info('Database seed completed')
    process.exit(0)
  } catch (error) {
    logger.error('Database seed failed', error)
    process.exit(1)
  }
}

void main()
