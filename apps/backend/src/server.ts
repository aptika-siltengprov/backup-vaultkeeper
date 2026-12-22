import { app } from './app.js'
import { config } from './config/index.js'
import { logger } from './utils/logger.js'
import { seedOwner } from './platform/index.js'
import { initDatabase, runAuthMigrations } from './db-init-service.js'
import {
  abortActiveDependencyScans,
  reconcileStaleDependencyScans,
} from './modules/dependencies/index.js'
import type { Server } from 'node:http'

let server: Server

async function startServer() {
  try {
    // Run schema initialization and owner seed logic before starting the HTTP server
    initDatabase()
    reconcileStaleDependencyScans()
    await runAuthMigrations()
    await seedOwner()

    server = app.listen(config.port, () => {
      logger.info(`Server running on port ${config.port} in ${config.nodeEnv} mode`)
    })
    // Allow long-running streaming backup uploads/downloads; bounded by Nginx 30m timeout and job leases
    server.requestTimeout = 0
  } catch (error) {
    logger.error('Failed to start server during initialization', error)
    process.exit(1)
  }
}

function gracefulShutdown(signal: string) {
  logger.info(`${signal} received — shutting down gracefully`)
  abortActiveDependencyScans()

  const forceExit = setTimeout(() => {
    logger.error('Forced shutdown after timeout')
    process.exit(1)
  }, 10000)
  forceExit.unref()

  if (server) {
    server.close(() => {
      clearTimeout(forceExit)
      logger.info('HTTP server closed')
      process.exit(0)
    })
  } else {
    clearTimeout(forceExit)
    process.exit(0)
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))

void startServer()
