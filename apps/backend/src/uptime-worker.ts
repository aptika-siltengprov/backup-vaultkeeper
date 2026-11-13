import crypto from 'node:crypto'
import { initDatabase } from './db-init-service.js'
import { logger } from './utils/logger.js'
import { executeWorkerCycle } from './services/uptime-worker-service.js'

let isRunning = false
let pollTimeout: ReturnType<typeof setTimeout> | null = null
const workerId = `worker-${process.pid}-${crypto.randomBytes(3).toString('hex')}`

export interface StartWorkerOptions {
  pollIntervalMs?: number
  runOnce?: boolean
}

/**
 * Starts the standalone uptime worker loop.
 */
export async function startUptimeWorker(options: StartWorkerOptions = {}): Promise<void> {
  const { pollIntervalMs = 2000, runOnce = false } = options

  initDatabase()
  logger.info('Uptime worker started (id=%s)', workerId)
  isRunning = true

  const runLoop = async (): Promise<void> => {
    if (!isRunning) return

    try {
      const processed = await executeWorkerCycle(workerId)
      // If we processed items, immediately re-check for more work
      if (processed > 0 && isRunning && !runOnce) {
        pollTimeout = setTimeout(() => {
          void runLoop()
        }, 100)
        return
      }
    } catch (err) {
      logger.error('Error during worker cycle: %s', err)
    }

    if (!runOnce && isRunning) {
      pollTimeout = setTimeout(() => {
        void runLoop()
      }, pollIntervalMs)
    }
  }

  if (runOnce) {
    await executeWorkerCycle(workerId)
  } else {
    void runLoop()
  }
}

/**
 * Gracefully shuts down the uptime worker.
 */
export function gracefulShutdown(signal: string, exitProcess = true): void {
  logger.info('%s received — shutting down uptime worker', signal)
  isRunning = false

  if (pollTimeout) {
    clearTimeout(pollTimeout)
    pollTimeout = null
  }

  logger.info('Uptime worker stopped')
  if (exitProcess) {
    process.exit(0)
  }
}

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
  process.on('SIGINT', () => gracefulShutdown('SIGINT'))

  startUptimeWorker().catch((err) => {
    logger.error('Failed to start uptime worker: %s', err)
    process.exit(1)
  })
}
