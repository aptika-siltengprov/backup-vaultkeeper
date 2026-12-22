import dotenv from 'dotenv'
import path from 'node:path'
import fs from 'node:fs'

const envNodeEnv = process.env.NODE_ENV || 'development'

const dotenvOptions = { quiet: envNodeEnv === 'test' }

if (envNodeEnv === 'test') {
  const testEnvPath = path.resolve(process.cwd(), '.env.test')
  if (fs.existsSync(testEnvPath)) {
    dotenv.config({ path: testEnvPath, ...dotenvOptions })
  }
} else {
  // Load environment files:
  // 1. Monorepo root .env (primary source of truth)
  // 2. Local app .env (if present, can override or add app-specific vars)
  const rootEnvCandidates = [
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(process.cwd(), '../.env'),
    path.resolve(process.cwd(), '.env'),
  ]
  for (const candidate of rootEnvCandidates) {
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate, override: true, ...dotenvOptions })
    }
  }
}

interface Config {
  nodeEnv: string
  port: number
  corsOrigin: string
  rateLimitWindowMs: number
  rateLimitMaxRequests: number
  authRateLimitWindowMs: number
  authRateLimitMaxRequests: number
  backupClientRateLimitWindowMs: number
  backupClientRateLimitMaxRequests: number
  agentKeyRateLimitWindowMs: number
  agentKeyRateLimitMaxRequests: number
  agentKeyMaxTtlDays: number
  isDev: boolean
  isProd: boolean
  isTest: boolean
  authMode: 'password' | 'full'
  betterAuthSecret: string
  betterAuthUrl: string
  authOwnerPassword?: string
  databasePath: string
  ssrfGuardEnabled: boolean
  backupJobLeaseMinutes: number
  backupJobMaxRuntimeHours: number
  backupPresignedUrlTtlSeconds: number
  backupLocalUploadMaxBytes: number
  schedulerMaxCatchupMinutes: number
  backupAlertWebhookUrl?: string
  backupAlertWebhookToken?: string
  backupAlertOverdueCooldownHours: number
  dependencyLocalRoots: string[]
}

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue
  if (value === undefined || (value === '' && defaultValue === undefined)) {
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value
}

const nodeEnv = getEnvVar('NODE_ENV', 'development')

const authMode = getEnvVar('AUTH_MODE', 'password')
if (authMode !== 'password' && authMode !== 'full') {
  throw new Error(`Invalid AUTH_MODE: ${authMode}. Must be either "password" or "full".`)
}

const betterAuthSecret = getEnvVar('BETTER_AUTH_SECRET')
if (betterAuthSecret.length < 32) {
  throw new Error(
    `BETTER_AUTH_SECRET must be at least 32 characters (got ${betterAuthSecret.length}). ` +
      'Generate one with: openssl rand -base64 32',
  )
}
const betterAuthUrl = getEnvVar('BETTER_AUTH_URL')

const authOwnerPassword = process.env.AUTH_OWNER_PASSWORD
if (authMode === 'password' && !authOwnerPassword) {
  throw new Error(
    "Missing required environment variable: AUTH_OWNER_PASSWORD (required when AUTH_MODE is 'password')",
  )
}

export function parsePositiveIntEnv(name: string, raw: string): number {
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(
      `Invalid environment variable ${name}: expected a positive integer, got "${raw}"`,
    )
  }
  return parsed
}

export const config: Config = {
  nodeEnv,
  port: parsePositiveIntEnv('PORT', process.env.BACKEND_PORT || getEnvVar('PORT', '3000')),
  corsOrigin:
    process.env.CORS_ORIGIN ||
    (process.env.VITE_PORT ? `http://localhost:${process.env.VITE_PORT}` : null) ||
    (process.env.FRONTEND_PORT ? `http://localhost:${process.env.FRONTEND_PORT}` : null) ||
    'http://localhost:5173',
  rateLimitWindowMs: parsePositiveIntEnv(
    'RATE_LIMIT_WINDOW_MS',
    getEnvVar('RATE_LIMIT_WINDOW_MS', '900000'),
  ),
  rateLimitMaxRequests: parsePositiveIntEnv(
    'RATE_LIMIT_MAX_REQUESTS',
    getEnvVar('RATE_LIMIT_MAX_REQUESTS', '500'),
  ),
  authRateLimitWindowMs: parsePositiveIntEnv(
    'AUTH_RATE_LIMIT_WINDOW_MS',
    getEnvVar('AUTH_RATE_LIMIT_WINDOW_MS', '300000'),
  ),
  authRateLimitMaxRequests: parsePositiveIntEnv(
    'AUTH_RATE_LIMIT_MAX_REQUESTS',
    getEnvVar('AUTH_RATE_LIMIT_MAX_REQUESTS', '20'),
  ),
  backupClientRateLimitWindowMs: parsePositiveIntEnv(
    'BACKUP_CLIENT_RATE_LIMIT_WINDOW_MS',
    getEnvVar('BACKUP_CLIENT_RATE_LIMIT_WINDOW_MS', '900000'),
  ),
  backupClientRateLimitMaxRequests: parsePositiveIntEnv(
    'BACKUP_CLIENT_RATE_LIMIT_MAX_REQUESTS',
    getEnvVar('BACKUP_CLIENT_RATE_LIMIT_MAX_REQUESTS', '2000'),
  ),
  agentKeyRateLimitWindowMs: parsePositiveIntEnv(
    'AGENT_KEY_RATE_LIMIT_WINDOW_MS',
    getEnvVar('AGENT_KEY_RATE_LIMIT_WINDOW_MS', '900000'),
  ),
  agentKeyRateLimitMaxRequests: parsePositiveIntEnv(
    'AGENT_KEY_RATE_LIMIT_MAX_REQUESTS',
    getEnvVar('AGENT_KEY_RATE_LIMIT_MAX_REQUESTS', '2000'),
  ),
  agentKeyMaxTtlDays: parsePositiveIntEnv(
    'AGENT_KEY_MAX_TTL_DAYS',
    getEnvVar('AGENT_KEY_MAX_TTL_DAYS', '30'),
  ),
  isDev: nodeEnv === 'development',
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  authMode,
  betterAuthSecret,
  betterAuthUrl,
  authOwnerPassword,
  databasePath: getEnvVar('DATABASE_PATH', 'data/auth.db'),
  ssrfGuardEnabled:
    getEnvVar('SSRF_GUARD_ENABLED', nodeEnv === 'production' ? 'true' : 'false') === 'true',
  backupJobLeaseMinutes: parsePositiveIntEnv(
    'BACKUP_JOB_LEASE_MINUTES',
    getEnvVar('BACKUP_JOB_LEASE_MINUTES', '30'),
  ),
  backupJobMaxRuntimeHours: parsePositiveIntEnv(
    'BACKUP_JOB_MAX_RUNTIME_HOURS',
    getEnvVar('BACKUP_JOB_MAX_RUNTIME_HOURS', '24'),
  ),
  backupPresignedUrlTtlSeconds: parsePositiveIntEnv(
    'BACKUP_PRESIGNED_URL_TTL_SECONDS',
    getEnvVar('BACKUP_PRESIGNED_URL_TTL_SECONDS', '900'),
  ),
  backupLocalUploadMaxBytes: parsePositiveIntEnv(
    'BACKUP_LOCAL_UPLOAD_MAX_BYTES',
    getEnvVar('BACKUP_LOCAL_UPLOAD_MAX_BYTES', '10737418240'),
  ),
  schedulerMaxCatchupMinutes: parsePositiveIntEnv(
    'SCHEDULER_MAX_CATCHUP_MINUTES',
    getEnvVar('SCHEDULER_MAX_CATCHUP_MINUTES', '60'),
  ),
  backupAlertWebhookUrl: parseOptionalHttpUrlEnv(
    'BACKUP_ALERT_WEBHOOK_URL',
    process.env.BACKUP_ALERT_WEBHOOK_URL,
  ),
  backupAlertWebhookToken: parseOptionalStringEnv(process.env.BACKUP_ALERT_WEBHOOK_TOKEN),
  backupAlertOverdueCooldownHours: parsePositiveIntEnv(
    'BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS',
    getEnvVar('BACKUP_ALERT_OVERDUE_COOLDOWN_HOURS', '24'),
  ),
  dependencyLocalRoots: parseAbsolutePathListEnv(getEnvVar('DEPENDENCY_LOCAL_ROOTS', '')),
}

export function parsePathListEnv(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

export function parseAbsolutePathListEnv(raw: string | undefined): string[] {
  const entries = parsePathListEnv(raw)
  for (const entry of entries) {
    if (!path.isAbsolute(entry)) {
      throw new Error(
        `Invalid DEPENDENCY_LOCAL_ROOTS entry "${entry}": every entry must be an absolute path`,
      )
    }
  }
  return entries
}

export function parseOptionalStringEnv(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : undefined
}

export function parseOptionalHttpUrlEnv(name: string, raw: string | undefined): string | undefined {
  const trimmed = raw?.trim()
  if (!trimmed) {
    return undefined
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Invalid ${name}: "${trimmed}" must be a valid HTTP/HTTPS URL`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid ${name}: "${trimmed}" must use http or https protocol`)
  }
  return parsed.toString()
}
