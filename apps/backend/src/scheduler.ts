import { db } from './db.js'
import { config } from './config/index.js'
import { initDatabase, runAuthMigrations } from './db-init-service.js'
import { emitVerificationFailedAlert } from './modules/backup/alerts/backup-alert-emitters.js'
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

const SHUTDOWN_DRAIN_TIMEOUT_MS = 10_000

let alignTimeout: ReturnType<typeof setTimeout> | null = null
let tickInterval: ReturnType<typeof setInterval> | null = null
let uptimeTickInterval: ReturnType<typeof setInterval> | null = null
let isTickInFlight = false
let isVerificationInFlight = false
let lastProcessedMinute: number | null = null
let activeTickPromise: Promise<unknown> | null = null
let activeVerificationPromise: Promise<unknown> | null = null

export function resetSchedulerState(): void {
  isTickInFlight = false
  isVerificationInFlight = false
  lastProcessedMinute = null
  activeTickPromise = null
  activeVerificationPromise = null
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

function loadPersistedLastProcessedMinute(): number | null {
  const row = db
    .prepare('SELECT last_processed_minute FROM process_heartbeats WHERE process_name = ?')
    .get('scheduler') as { last_processed_minute: number | null } | undefined
  return row?.last_processed_minute ?? null
}

function upsertSchedulerHeartbeat(
  durationMs: number,
  status: 'ok' | 'error' = 'ok',
  completedMinute: number | null = null,
): void {
  const nowIso = new Date().toISOString()
  db.prepare(
    `INSERT INTO process_heartbeats (process_name, last_tick_at, last_tick_duration_ms, status, updated_at, last_processed_minute)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(process_name) DO UPDATE SET
       last_tick_at = excluded.last_tick_at,
       last_tick_duration_ms = excluded.last_tick_duration_ms,
       status = excluded.status,
       updated_at = excluded.updated_at,
       last_processed_minute = COALESCE(excluded.last_processed_minute, process_heartbeats.last_processed_minute)`,
  ).run('scheduler', nowIso, durationMs, status, nowIso, completedMinute)
}

/**
 * Executes a single scheduler tick: evaluates all app schedules
 * and triggers matching backups and verifications.
 */
export async function executeTick(
  now: Date = new Date(),
  triggeredProjectIds?: Set<number>,
): Promise<void> {
  await sweepExpiredJobsAndCleanup()
  const projects = listSchedulableProjects()

  await runWithConcurrency(projects, PROJECT_CONCURRENCY_LIMIT, async (project) => {
    if (triggeredProjectIds?.has(project.id)) return
    if (project.backup_schedule && project.url && project.trigger_token_encrypted) {
      try {
        if (cronMatches(project.backup_schedule, now)) {
          triggeredProjectIds?.add(project.id)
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
  })
}

export async function executeVerificationTick(now: Date = new Date()): Promise<void> {
  const projects = listSchedulableProjects()

  await runWithConcurrency(projects, PROJECT_CONCURRENCY_LIMIT, async (project) => {
    if (project.verification_schedule) {
      try {
        if (cronMatches(project.verification_schedule, now)) {
          const verifications = await scheduleVerification(project.id)
          if (verifications.length > 0 && verifications.every((v) => v.status === 'failed')) {
            emitVerificationFailedAlert({
              project: { id: project.id, name: project.name, key: project.key },
              totalChecked: verifications.length,
              failedCount: verifications.length,
              passedCount: 0,
              triggerSource: 'scheduled',
              jobIds: verifications.map((v) => v.backup_job_id as unknown as number),
            })
          }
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

export async function runVerificationTick(now: Date = new Date()): Promise<boolean> {
  if (isVerificationInFlight) {
    logger.warn('Verification tick skipped: previous verification still in-flight (overlap)')
    return false
  }

  isVerificationInFlight = true
  try {
    await executeVerificationTick(now)
    return true
  } finally {
    isVerificationInFlight = false
  }
}

export async function runSchedulerTick(now: Date = new Date()): Promise<boolean> {
  if (isTickInFlight) {
    logger.warn('Scheduler tick skipped: previous tick still in-flight (overlap)')
    return false
  }

  isTickInFlight = true
  const startMs = Date.now()
  let tickStatus: 'ok' | 'error' = 'ok'
  let completedMinute: number | null = null

  try {
    if (lastProcessedMinute === null) {
      lastProcessedMinute = loadPersistedLastProcessedMinute()
    }

    const currentMinute = floorToMinuteMs(now)
    const minutesToProcess: number[] = []

    if (lastProcessedMinute === null || currentMinute <= lastProcessedMinute) {
      minutesToProcess.push(currentMinute)
    } else {
      const missedCount = Math.floor((currentMinute - lastProcessedMinute) / TICK_INTERVAL_MS)
      const cappedCount = Math.min(missedCount, config.schedulerMaxCatchupMinutes)
      const startMinute = currentMinute - (cappedCount - 1) * TICK_INTERVAL_MS
      for (let m = startMinute; m <= currentMinute; m += TICK_INTERVAL_MS) {
        minutesToProcess.push(m)
      }
    }

    const triggeredProjectIds = new Set<number>()
    for (const minuteMs of minutesToProcess) {
      await executeTick(new Date(minuteMs), triggeredProjectIds)
    }
    lastProcessedMinute = currentMinute
    completedMinute = currentMinute
    return true
  } catch (err) {
    tickStatus = 'error'
    throw err
  } finally {
    isTickInFlight = false
    try {
      upsertSchedulerHeartbeat(Date.now() - startMs, tickStatus, completedMinute)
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
    const p = runSchedulerTick()
      .catch((err) => logger.error('Scheduler tick failed: %s', err))
      .finally(() => {
        if (activeTickPromise === p) activeTickPromise = null
      })
    activeTickPromise = p

    const vp = runVerificationTick()
      .catch((err) => logger.error('Verification tick failed: %s', err))
      .finally(() => {
        if (activeVerificationPromise === vp) activeVerificationPromise = null
      })
    activeVerificationPromise = vp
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

  alignTimeout = setTimeout(() => {
    alignTimeout = null
    runTick()
    tickInterval = setInterval(runTick, TICK_INTERVAL_MS)
  }, delay)
}

export async function gracefulShutdown(signal: string, exitProcess = true): Promise<void> {
  logger.info('%s received — shutting down scheduler', signal)

  if (alignTimeout) {
    clearTimeout(alignTimeout)
    alignTimeout = null
  }

  if (tickInterval) {
    clearInterval(tickInterval)
    tickInterval = null
  }

  if (uptimeTickInterval) {
    clearInterval(uptimeTickInterval)
    uptimeTickInterval = null
  }

  const inFlight = [activeTickPromise, activeVerificationPromise].filter(
    (p): p is Promise<unknown> => p !== null,
  )
  if (inFlight.length > 0) {
    logger.info(
      'Waiting up to %dms for in-flight scheduler work to finish',
      SHUTDOWN_DRAIN_TIMEOUT_MS,
    )
    await Promise.race([
      Promise.allSettled(inFlight),
      new Promise<void>((resolve) => setTimeout(resolve, SHUTDOWN_DRAIN_TIMEOUT_MS)),
    ])
  }

  try {
    db.close()
  } catch (err) {
    logger.warn('Failed to close database during scheduler shutdown: %s', err)
  }

  logger.info('Scheduler stopped')
  if (exitProcess) {
    process.exit(0)
  }
}

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGTERM', () => {
    void gracefulShutdown('SIGTERM')
  })
  process.on('SIGINT', () => {
    void gracefulShutdown('SIGINT')
  })

  startScheduler().catch((err) => {
    logger.error('Failed to start scheduler: %s', err)
    process.exit(1)
  })
}
