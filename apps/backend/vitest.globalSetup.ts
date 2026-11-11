import fs from 'node:fs'
import path from 'node:path'

export async function setup() {
  // Ensure NODE_ENV is set to test so config/index.js loads the test config correctly
  process.env.NODE_ENV = 'test'

  // Set AUTH_MODE to full before importing config so that the migration schema includes the username fields
  const originalAuthMode = process.env.AUTH_MODE
  process.env.AUTH_MODE = 'full'

  // Dynamically import config to get the correct databasePath
  const { config } = await import('./src/config/index.js')

  const dbPath = path.isAbsolute(config.databasePath)
    ? config.databasePath
    : path.resolve(process.cwd(), config.databasePath)

  const dataDir = path.dirname(dbPath)

  // Clean up existing test database and SQLite journal files
  for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(file)) {
      fs.unlinkSync(file)
    }
  }

  // Ensure data directory exists
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true })
  }

  // Run Better Auth migration to create schema programmatically
  try {
    const { getMigrations } = await import('better-auth/db/migration')
    const { auth } = await import('./src/services/auth-service.js')

    const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options)
    if (toBeCreated.length > 0 || toBeAdded.length > 0) {
      await runMigrations()
    }

    const { initDatabase } = await import('./src/db-init-service.js')
    initDatabase()
    console.log('✓ Test database schema created programmatically')
  } catch (error) {
    console.error('✗ Failed to create database schema:', error)
    throw error
  } finally {
    if (originalAuthMode) {
      process.env.AUTH_MODE = originalAuthMode
    } else {
      delete process.env.AUTH_MODE
    }
  }
}

export async function teardown() {
  // Optional: clean up test database after all tests
}
