import { db } from './db.js'
import { initDatabase } from './db-init-service.js'
import { logger } from './utils/logger.js'
import { cronMatches } from './scheduler-cron.js'
import { scheduleBackup } from './services/backup-jobs-service.js'
import { scheduleVerification } from './services/backup-verification-service.js'

const TICK_INTERVAL_MS = 60_000

interface SchedulableApp {
  id: number
  name: string
  default_storage_target_id: number | null
  backup_schedule: string | null
  verification_schedule: string | null
}

let tickInterval: ReturnType<typeof setInterval> | null = null

/**
 * Executes a single scheduler tick: evaluates all app schedules
 * and triggers matching backups and verifications.
 */
export async function executeTick(now: Date = new Date()): Promise<void> {
  const apps = db
    .prepare(
      `
      SELECT id, name, default_storage_target_id, backup_schedule, verification_schedule
      FROM apps
      WHERE deleted_at IS NULL
        AND (backup_schedule IS NOT NULL OR verification_schedule IS NOT NULL)
    `,
    )
    .all() as SchedulableApp[]

  logger.debug('Scheduler tick: evaluating %d apps', apps.length)

  for (const app of apps) {
    if (app.backup_schedule && cronMatches(app.backup_schedule, now)) {
      try {
        if (!app.default_storage_target_id) {
          logger.warn(
            'Skipping scheduled backup for app %s (%d): no default storage target',
            app.name,
            app.id,
          )
        } else {
          const job = scheduleBackup(app.id, app.default_storage_target_id)
          logger.info(
            'Scheduled backup for app %s (%d): job %s status %s',
            app.name,
            app.id,
            job.id,
            job.status,
          )
        }
      } catch (err) {
        logger.error('Failed to schedule backup for app %s (%d): %s', app.name, app.id, err)
      }
    }

    if (app.verification_schedule && cronMatches(app.verification_schedule, now)) {
      try {
        const results = await scheduleVerification(app.id)
        logger.info(
          'Scheduled verification for app %s (%d): %d attempts',
          app.name,
          app.id,
          results.length,
        )
      } catch (err) {
        logger.error('Failed to schedule verification for app %s (%d): %s', app.name, app.id, err)
      }
    }
  }
}

function alignToMinute(): number {
  const now = new Date()
  return (60 - now.getSeconds()) * 1000
}

function main(): void {
  initDatabase()
  logger.info('Scheduler process started')

  // Align first tick to the start of the next minute
  const delay = alignToMinute()
  logger.debug('Scheduler aligning to next minute, delay %dms', delay)

  const runTick = (): void => {
    executeTick().catch((err) => logger.error('Scheduler tick failed: %s', err))
  }

  setTimeout(() => {
    runTick()
    tickInterval = setInterval(runTick, TICK_INTERVAL_MS)
  }, delay)
}

function gracefulShutdown(signal: string): void {
  logger.info('%s received — shutting down scheduler', signal)

  if (tickInterval) {
    clearInterval(tickInterval)
    tickInterval = null
  }

  logger.info('Scheduler stopped')
  process.exit(0)
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))

main()
