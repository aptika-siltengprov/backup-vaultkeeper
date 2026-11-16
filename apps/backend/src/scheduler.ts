import { initDatabase, runAuthMigrations } from './db-init-service.js'
import { logger } from './utils/logger.js'
import { cronMatches } from './scheduler-cron.js'
import {
  triggerBackup,
  triggerProjectBackup,
  scheduleVerification,
  listSchedulableApps,
  listSchedulableProjects,
} from './modules/backup/index.js'
import { executeUptimeSchedulerTick } from './modules/uptime/index.js'

const TICK_INTERVAL_MS = 60_000
const UPTIME_TICK_INTERVAL_MS = 10_000

let tickInterval: ReturnType<typeof setInterval> | null = null
let uptimeTickInterval: ReturnType<typeof setInterval> | null = null

/**
 * Executes a single scheduler tick: evaluates all app schedules
 * and triggers matching backups and verifications.
 */
export async function executeTick(now: Date = new Date()): Promise<void> {
  const apps = listSchedulableApps()

  logger.debug('Scheduler tick: evaluating %d apps', apps.length)

  for (const app of apps) {
    if (app.backup_schedule && cronMatches(app.backup_schedule, now)) {
      try {
        const job = await triggerBackup(app.id, { mode: 'scheduled' })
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

  const projects = listSchedulableProjects()

  for (const project of projects) {
    if (
      project.backup_schedule &&
      project.url &&
      project.trigger_token_encrypted &&
      cronMatches(project.backup_schedule, now)
    ) {
      try {
        const job = await triggerProjectBackup(project.id, { mode: 'scheduled' })
        logger.info(
          'Scheduled backup for project %s (%d): job %s status %s',
          project.name,
          project.id,
          job.id,
          job.status,
        )
      } catch (err) {
        logger.error(
          'Failed to schedule backup for project %s (%d): %s',
          project.name,
          project.id,
          err,
        )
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

  const runUptimeTick = (): void => {
    try {
      executeUptimeSchedulerTick()
    } catch (err) {
      logger.error('Uptime scheduler tick failed: %s', err)
    }
  }

  runUptimeTick()
  uptimeTickInterval = setInterval(runUptimeTick, UPTIME_TICK_INTERVAL_MS)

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

  if (uptimeTickInterval) {
    clearInterval(uptimeTickInterval)
    uptimeTickInterval = null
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
