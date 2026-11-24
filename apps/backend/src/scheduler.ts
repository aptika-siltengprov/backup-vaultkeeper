import { db } from './db.js'
import { initDatabase, runAuthMigrations } from './db-init-service.js'
import { logger } from './utils/logger.js'
import { cronMatches } from './scheduler-cron.js'
import {
  triggerProjectBackup,
  listSchedulableProjects,
  scheduleVerification,
  sweepExpiredJobsAndCleanup,
} from './modules/backup/index.js'
import { executeUptimeSchedulerTick } from './modules/uptime/index.js'

const TICK_INTERVAL_MS = 60_000
const UPTIME_TICK_INTERVAL_MS = 10_000
const PROJECT_CONCURRENCY_LIMIT = 5
const MAX_CATCHUP_MINUTES = 5

let tickInterval: ReturnType<typeof setInterval> | null = null
let uptimeTickInterval: ReturnType<typeof setInterval> | null = null
let isTickInFlight = false
let lastProcessedMinute: number | null = null

export function resetSchedulerState(): void {
  isTickInFlight = false
  lastProcessedMinute = null
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return
  let nextIndex = 0
  const workerCount = Math.min(limit, items.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIndex < items.length) {
      const current = nextIndex++
      await Promise.allSettled([fn(items[current])])
    }
  })
  await Promise.allSettled(workers)
}

function floorToMinuteMs(date: Date): number {
  return Math.floor(date.getTime() / TICK_INTERVAL_MS) * TICK_INTERVAL_MS
}

function upsertSchedulerHeartbeat(durationMs: number, status: 'ok' | 'error' = 'ok'): void {
  const nowIso = new Date().toISOString()
  db.prepare(
    `INSERT INTO process_heartbeats (process_name, last_tick_at, last_tick_duration_ms, status, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(process_name) DO UPDATE SET
       last_tick_at = excluded.last_tick_at,
       last_tick_duration_ms = excluded.last_tick_duration_ms,
       status = excluded.status,
       updated_at = excluded.updated_at`,
  ).run('scheduler', nowIso, durationMs, status, nowIso)
}

/**
 * Executes a single scheduler tick: evaluates all app schedules
 * and triggers matching backups and verifications.
 */
export async function executeTick(now: Date = new Date()): Promise<void> {
  await sweepExpiredJobsAndCleanup()
  const projects = listSchedulableProjects()

  await runWithConcurrency(projects, PROJECT_CONCURRENCY_LIMIT, async (project) => {
    if (project.backup_schedule && project.url && project.trigger_token_encrypted) {
      try {
        if (cronMatches(project.backup_schedule, now)) {
          const job = await triggerProjectBackup(project.id, { mode: 'scheduled' })
          logger.info(
            'Scheduled backup for project %s (%d): job %s status %s',
            project.name,
            project.id,
            job.id,
            job.status,
          )
        }
      } catch (err) {
        logger.error(
          'Failed to schedule backup for project %s (%d): %s',
          project.name,
          project.id,
          err,
        )
      }
    }

    if (project.verification_schedule) {
      try {
        if (cronMatches(project.verification_schedule, now)) {
          const verifications = await scheduleVerification(project.id)
          logger.info(
            'Scheduled verification for project %s (%d): %d files checked',
            project.name,
            project.id,
            verifications.length,
          )
        }
      } catch (err) {
        logger.error(
          'Failed to schedule verification for project %s (%d): %s',
          project.name,
          project.id,
          err,
        )
      }
    }
  })
}

export async function runSchedulerTick(now: Date = new Date()): Promise<boolean> {
  if (isTickInFlight) {
    logger.warn('Scheduler tick skipped: previous tick still in-flight (overlap)')
    return false
  }

  isTickInFlight = true
  const startMs = Date.now()
  let tickStatus: 'ok' | 'error' = 'ok'

  try {
    const currentMinute = floorToMinuteMs(now)
    const minutesToProcess: number[] = []

    if (lastProcessedMinute === null || currentMinute <= lastProcessedMinute) {
      minutesToProcess.push(currentMinute)
    } else {
      const missedCount = Math.floor((currentMinute - lastProcessedMinute) / TICK_INTERVAL_MS)
      const cappedCount = Math.min(missedCount, MAX_CATCHUP_MINUTES)
      const startMinute = currentMinute - (cappedCount - 1) * TICK_INTERVAL_MS
      for (let m = startMinute; m <= currentMinute; m += TICK_INTERVAL_MS) {
        minutesToProcess.push(m)
      }
    }

    for (const minuteMs of minutesToProcess) {
      await executeTick(new Date(minuteMs))
    }
    lastProcessedMinute = currentMinute
    return true
  } catch (err) {
    tickStatus = 'error'
    throw err
  } finally {
    isTickInFlight = false
    try {
      upsertSchedulerHeartbeat(Date.now() - startMs, tickStatus)
    } catch (err) {
      logger.error('Failed to upsert scheduler heartbeat: %s', err)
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
    runSchedulerTick().catch((err) => logger.error('Scheduler tick failed: %s', err))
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
