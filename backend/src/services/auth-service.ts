import { betterAuth } from 'better-auth'
import { toNodeHandler } from 'better-auth/node'
import { username } from 'better-auth/plugins'
import Database from 'better-sqlite3'
import type { Database as BetterSqlite3Database } from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import type { NextFunction, Request, Response } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config/index.js'
import { hashKey } from '../utils/crypto.js'
import type { UserResponse } from '../types/index.js'
import { logger } from '../utils/logger.js'

declare module 'express-serve-static-core' {
  interface Request {
    appId?: number
  }
}

const dbPath = path.isAbsolute(config.databasePath)
  ? config.databasePath
  : path.resolve(process.cwd(), config.databasePath)

const dataDir = path.dirname(dbPath)
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

export const db: BetterSqlite3Database = new Database(dbPath)

const isFullMode = config.authMode === 'full'

const auth = betterAuth({
  database: db,
  emailAndPassword: {
    enabled: true,
  },
  plugins: isFullMode ? [username()] : [],
  user: isFullMode
    ? undefined
    : {
        additionalFields: {
          username: {
            type: 'string',
            required: false,
          },
        },
      },
  secret: config.betterAuthSecret,
  baseURL: config.betterAuthUrl,
  trustedOrigins: [config.corsOrigin],
})

// Used by Better Auth CLI (migrate, generate) for schema detection.
export { auth }

export const handler = toNodeHandler(auth) as (req: Request, res: Response) => void

const OWNER_EMAIL = 'owner@mail.local'

export async function seedOwner(): Promise<void> {
  const { authOwnerPassword } = config

  if (!authOwnerPassword) {
    logger.info('Owner seeding skipped: AUTH_OWNER_PASSWORD is not set')
    return
  }

  try {
    const owner = db.prepare('SELECT id FROM user WHERE email = ?').get(OWNER_EMAIL)
    if (owner) {
      logger.info(`Owner account already exists (${OWNER_EMAIL})`)
      return
    }
  } catch (error) {
    logger.error('Failed to query database for owner account during seeding check', error)
    throw error
  }

  try {
    logger.info('Owner account not found. Seeding owner account...')

    await auth.api.signUpEmail({
      body: {
        email: OWNER_EMAIL,
        name: 'Owner',
        password: authOwnerPassword,
      },
    })

    logger.info('Owner account successfully seeded')
  } catch (error) {
    logger.error('Failed to seed owner account', error)
    throw error
  }
}

export interface CreateUserArgs {
  email: string
  password: string
  name: string
  username?: string
}

export async function createUser(args: CreateUserArgs): Promise<string> {
  const response = await auth.api.signUpEmail({
    body: {
      email: args.email,
      password: args.password,
      name: args.name,
      ...(args.username ? { username: args.username } : {}),
    },
  })
  return response.user.id
}

export async function resetPassword(email: string, newPassword: string): Promise<void> {
  const user = db.prepare('SELECT id FROM user WHERE email = ?').get(email) as
    | { id: string }
    | undefined

  if (!user) {
    throw new Error('User not found')
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10)

  db.prepare("UPDATE account SET password = ? WHERE userId = ? AND providerId = 'credential'").run(
    hashedPassword,
    user.id,
  )
}

interface UserRow {
  id: string
  name: string
  email: string
  username: string | null
  image: string | null
  emailVerified: number
  createdAt: string
  updatedAt: string
}

export function listUsers(): UserResponse[] {
  const rows = db
    .prepare(
      'SELECT id, name, email, username, image, emailVerified, createdAt, updatedAt FROM user',
    )
    .all() as UserRow[]

  return rows.map((row) => ({
    ...row,
    emailVerified: row.emailVerified === 1,
  }))
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') {
      headers.set(key, value)
    } else if (Array.isArray(value)) {
      for (const v of value) {
        headers.append(key, v)
      }
    }
  }

  const session = await auth.api.getSession({ headers })

  if (!session) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }

  next()
}

export function requireAppKey(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }

  const token = authHeader.slice(7)
  if (!token) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }
  const keyHash = hashKey(token)

  const keyRow = db
    .prepare('SELECT id, app_id FROM app_keys WHERE key_hash = ? AND revoked_at IS NULL')
    .get(keyHash) as { id: number; app_id: number } | undefined

  if (!keyRow) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }

  const appRow = db
    .prepare("SELECT id FROM apps WHERE id = ? AND status = 'active' AND deleted_at IS NULL")
    .get(keyRow.app_id) as { id: number } | undefined

  if (!appRow) {
    res.status(401).json({ message: 'Unauthorized' })
    return
  }

  req.appId = keyRow.app_id

  const now = new Date().toISOString()
  db.prepare('UPDATE app_keys SET last_used_at = ? WHERE id = ?').run(now, keyRow.id)

  next()
}
