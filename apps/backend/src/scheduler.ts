import { db } from './db.js'
import { config } from './config/index.js'
import { initDatabase, runAuthMigrations } from './db-init-service.js'
import { logger } from './utils/logger.js'
import {
  executeBackupSchedulerTick,
  executeBackupVerificationTick,
} from './modules/backup/index.js'
import { executeUptimeSchedulerTick } from './modules/uptime/index.js'
import {
  abortActiveDependencyScans,
  executeDependencySchedulerTick,
  reconcileStaleDependencyScans,
} from './modules/dependencies/index.js'

const TICK_INTERVAL_MS = 60_000
const UPTIME_TICK_INTERVAL_MS = 10_000

const SHUTDOWN_DRAIN_TIMEOUT_MS = 10_000

let alignTimeout: ReturnType<typeof setTimeout> | null = null
let tickInterval: ReturnType<typeof setInterval> | null = null
let uptimeTickInterval: ReturnType<typeof setInterval> | null = null
let isTickInFlight = false
let isVerificationInFlight = false
let lastProcessedMinute: number | null = null
let activeTickPromise: Promise<unknown> | null = null
let activeVerificationPromise: Promise<unknown> | null = null
let activeDependencyPromise: Promise<unknown> | null = null

export function resetSchedulerState(): void {
  isTickInFlight = false
  isVerificationInFlight = false
  lastProcessedMinute = null
  activeTickPromise = null
  activeVerificationPromise = null
  activeDependencyPromise = null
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

export async function runVerificationTick(
  now: Date = new Date(),
  runner: (now: Date) => Promise<void> = executeBackupVerificationTick,
): Promise<boolean> {
  if (isVerificationInFlight) {
    logger.warn('Verification tick skipped: previous verification still in-flight (overlap)')
    return false
  }

  isVerificationInFlight = true
  try {
    await runner(now)
    return true
  } finally {
    isVerificationInFlight = false
  }
}

export async function runSchedulerTick(
  now: Date = new Date(),
  runner: (minutes: Date[], now: Date) => Promise<void> = executeBackupSchedulerTick,
): Promise<boolean> {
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
    const minutesToProcess: Date[] = []

    if (lastProcessedMinute === null || currentMinute <= lastProcessedMinute) {
      minutesToProcess.push(new Date(currentMinute))
    } else {
      const missedCount = Math.floor((currentMinute - lastProcessedMinute) / TICK_INTERVAL_MS)
      const cappedCount = Math.min(missedCount, config.schedulerMaxCatchupMinutes)
      const startMinute = currentMinute - (cappedCount - 1) * TICK_INTERVAL_MS
      for (let m = startMinute; m <= currentMinute; m += TICK_INTERVAL_MS) {
        minutesToProcess.push(new Date(m))
      }
    }

    await runner(minutesToProcess, now)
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
  reconcileStaleDependencyScans()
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

    if (activeDependencyPromise === null) {
      const dp = executeDependencySchedulerTick()
        .catch((err) => logger.error('Dependency scheduler tick failed: %s', err))
        .finally(() => {
          if (activeDependencyPromise === dp) activeDependencyPromise = null
        })
      activeDependencyPromise = dp
    }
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
  abortActiveDependencyScans()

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

  const inFlight = [activeTickPromise, activeVerificationPromise, activeDependencyPromise].filter(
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
