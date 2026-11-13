import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import type { SeedProdOptions } from './types.js'
import { seedBackupDomain } from './backup-seed.js'
import { seedTasksDomain } from './tasks-seed.js'
import { seedUptimeDomain } from './uptime-seed.js'
import { seedUsers } from './users-seed.js'

function clearExistingData(): void {
  logger.info('Clearing previous application records for fresh mock seeding...')

  // Drop child tables first in reverse dependency order
  const tables = [
    'uptime_incident_events',
    'uptime_incidents',
    'uptime_hourly_metrics',
    'uptime_check_results',
    'uptime_check_queue',
    'uptime_monitor_tags',
    'uptime_tags',
    'uptime_monitors',
    'uptime_services',
    'uptime_projects',
    'uptime_system_heartbeats',
    'subtasks',
    'task_label_assignments',
    'tasks',
    'task_labels',
    'milestones',
    'projects',
    'backup_file_verifications',
    'backup_jobs',
    'app_keys',
    'app_tags',
    'tags',
    'apps',
    'storage_targets',
  ]

  for (const table of tables) {
    db.prepare(`DELETE FROM ${table}`).run()
  }
}

export async function seedProdMockData(options: SeedProdOptions = {}): Promise<void> {
  const { clean = false, seedUsers: shouldSeedUsers = true } = options
  const now = new Date()

  logger.info('Starting production mock dataset seeding...')

  if (clean) {
    clearExistingData()
  }

  seedBackupDomain(now)
  seedTasksDomain(now)
  seedUptimeDomain(now)

  if (shouldSeedUsers) {
    await seedUsers()
  }

  logger.info('Production mock dataset seeding completed successfully')
}
