import Database from 'better-sqlite3'
import type { Database as BetterSqlite3Database } from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config/index.js'

const dbPath = path.isAbsolute(config.databasePath)
  ? config.databasePath
  : path.resolve(process.cwd(), config.databasePath)

const dataDir = path.dirname(dbPath)
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

export const db: BetterSqlite3Database = new Database(dbPath, { timeout: 5000 })
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')
