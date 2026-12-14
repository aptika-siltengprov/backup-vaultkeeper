import { betterAuth } from 'better-auth'
import { toNodeHandler } from 'better-auth/node'
import { username } from 'better-auth/plugins'
import { hashPassword } from 'better-auth/crypto'
import type { NextFunction, Request, Response } from 'express'
import { config } from '../../config/index.js'
import { db } from '../../db.js'
import type { UserResponse } from './auth.schemas.js'
import { logger } from '../../utils/logger.js'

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
  advanced: {
    cookiePrefix: 'meeatwork',
  },
  rateLimit: {
    enabled: config.isProd,
    customRules: {
      '/get-session': false,
    },
  },
})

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
    logger.info('Seeding owner account...')

    await auth.api.signUpEmail({
      body: {
        email: OWNER_EMAIL,
        name: 'Owner',
        password: authOwnerPassword,
      },
    })

    logger.info('Owner account successfully seeded')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (
      message.toLowerCase().includes('already exists') ||
      message.toLowerCase().includes('already used')
    ) {
      logger.info(`Owner account already exists (${OWNER_EMAIL})`)
      return
    }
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
    { id: string } | undefined

  if (!user) {
    throw new Error('User not found')
  }

  const hashedPassword = await hashPassword(newPassword)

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

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function getTrustedOrigins(): Set<string> {
  const origins = new Set<string>()
  if (config.corsOrigin) {
    origins.add(config.corsOrigin)
  }
  try {
    origins.add(new URL(config.betterAuthUrl).origin)
  } catch {
    // ignore invalid URL
  }
  return origins
}

function isTrustedOriginRequest(req: Request): boolean {
  const origin = req.headers.origin
  if (typeof origin === 'string') {
    return getTrustedOrigins().has(origin)
  }
  return req.headers['sec-fetch-site'] === 'same-origin'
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

  if (MUTATING_METHODS.has(req.method) && !isTrustedOriginRequest(req)) {
    res.status(403).json({ message: 'Forbidden' })
    return
  }

  res.locals.user = session.user
  next()
}
