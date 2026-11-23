import rateLimit from 'express-rate-limit'
import { config } from '../../../config/index.js'
import { requireBackupKey } from '../backup-keys/require-backup-key.js'

/**
 * Layer 1 (Pre-auth IP limiter):
 * Counts only failed authentication responses (401/403) per IP to block
 * brute-force Backup Key guessing without throttling valid clients.
 */
const preAuthIpLimiter = rateLimit({
  windowMs: config.authRateLimitWindowMs,
  max: config.authRateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode !== 401 && res.statusCode !== 403,
})

/**
 * Layer 2 (Post-auth per-Project limiter):
 * Isolates authenticated backup client traffic into per-Project buckets
 * with a generous quota suitable for streaming multipart uploads.
 */
const perProjectLimiter = rateLimit({
  windowMs: config.backupClientRateLimitWindowMs,
  max: config.backupClientRateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `project:${req.projectId}`,
})

export const backupClientAuth = [preAuthIpLimiter, requireBackupKey, perProjectLimiter] as const

const BACKUP_CLIENT_PATHS =
  /^\/api\/backup-jobs\/(?:start|active|report|[^/]+\/(?:heartbeat|upload-url|upload|result|multipart-uploads(?:\/.*)?))$/

export function isBackupClientPath(path: string): boolean {
  return BACKUP_CLIENT_PATHS.test(path)
}
