import { betterAuth } from 'better-auth'
import { toNodeHandler } from 'better-auth/node'
import { username } from 'better-auth/plugins'
import Database from 'better-sqlite3'
import type { Database as BetterSqlite3Database } from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import type { Request, Response } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config/index.js'
import { logger } from '../utils/logger.js'

const dataDir = path.resolve(process.cwd(), 'data')
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
}

const db: BetterSqlite3Database = new Database(path.join(dataDir, 'auth.db'))

const isFullMode = config.authMode === 'full'
const bypassSignUp = process.env.BYPASS_SIGNUP_LIMIT === 'true'

const auth = betterAuth({
  database: db,
  emailAndPassword: {
    enabled: true,
    disableSignUp: isFullMode && !bypassSignUp ? true : undefined,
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
