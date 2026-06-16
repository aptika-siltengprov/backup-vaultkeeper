import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export async function setup() {
  // Ensure NODE_ENV is set to test so config/index.js loads the test config correctly
  process.env.NODE_ENV = 'test'

  // Dynamically import config to get the correct databasePath
  const { config } = await import('./src/config/index.js')

  const dbPath = path.isAbsolute(config.databasePath)
    ? config.databasePath
    : path.resolve(process.cwd(), config.databasePath)

  const dataDir = path.dirname(dbPath)

  // Clean up existing test database
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath)
  }

  // Ensure data directory exists
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true })
  }

  // Run Better Auth migration to create schema
  // We explicitly run it with AUTH_MODE=full so the schema includes the username plugin fields
  try {
    execSync('npx -y auth@latest migrate --config src/services/auth-service.ts -y', {
      stdio: 'inherit',
      cwd: process.cwd(),
      timeout: 30000,
      env: {
        ...process.env,
        AUTH_MODE: 'full',
        DATABASE_PATH: config.databasePath,
      },
    })
    const { initDatabase } = await import('./src/services/db-init-service.js')
    initDatabase()
    console.log('✓ Test database schema created')
  } catch (error) {
    console.error('✗ Failed to create database schema:', error)
    throw error
  }
}

export async function teardown() {
  // Optional: clean up test database after all tests
}
