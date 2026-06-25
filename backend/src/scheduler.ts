import { db } from './db.js'
import { initDatabase, runAuthMigrations } from './db-init-service.js'
import { logger } from './utils/logger.js'
import { cronMatches } from './scheduler-cron.js'
import { triggerScheduled } from './services/backup-jobs-service.js'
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
        const job = await triggerScheduled(app.id)
        logger.info(
          'Scheduled backup for app %s (%d): job %s status %s',
          app.name,
          app.id,
          job.id,
          job.status,
        )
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

export function alignToMinute(now: Date = new Date()): number {
  return (60 - now.getSeconds()) * 1000
}

export async function startScheduler(): Promise<void> {
  initDatabase()
  await runAuthMigrations()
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

export function gracefulShutdown(signal: string, exitProcess = true): void {
  logger.info('%s received — shutting down scheduler', signal)

  if (tickInterval) {
    clearInterval(tickInterval)
    tickInterval = null
  }

  logger.info('Scheduler stopped')
  if (exitProcess) {
    process.exit(0)
  }
}

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
  process.on('SIGINT', () => gracefulShutdown('SIGINT'))

  startScheduler().catch((err) => {
    logger.error('Failed to start scheduler: %s', err)
    process.exit(1)
  })
}
