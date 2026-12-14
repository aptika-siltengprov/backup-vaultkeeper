import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { config } from './config/index.js'
import { apiRouter } from './routes/index.js'
import { errorHandler } from './middlewares/error-handler.js'
import { notFoundHandler } from './middlewares/not-found-handler.js'
import { requestLogger } from './middlewares/request-logger.js'
import { authHandler as handler } from './platform/index.js'
import { isBackupClientPath } from './modules/backup/index.js'
import { isAgentKeyBearerRequest, isTasksAgentPath } from './modules/tasks/index.js'
import { signUpGuard } from './middlewares/signup-guard.js'
import path from 'node:path'

const app = express()

// Trust first proxy so express-rate-limit reads x-forwarded-for correctly
app.set('trust proxy', 1)

// Serve uploads directory statically
app.use(
  '/uploads',
  express.static(path.resolve(process.cwd(), 'uploads'), {
    setHeaders: (res, filePath) => {
      if (path.extname(filePath).toLowerCase() === '.svg') {
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; style-src 'self' 'unsafe-inline'; sandbox",
        )
        res.setHeader('Content-Disposition', 'inline')
      }
    },
  }),
)

// 1. CORS runs first with credentials: true
app.use(cors({ origin: config.corsOrigin, credentials: true }))

// 2. Security headers — must run before Better Auth to cover auth routes
app.use(helmet())

// 3. Auth-specific rate limiter — tighter limits on sensitive auth endpoints only
//    /get-session is excluded: it's read-only and called on every navigation.
const AUTH_SENSITIVE_PATHS =
  /\/(sign-in|sign-up|forget-password|reset-password|change-password|change-email|delete-user|revoke-session|revoke-other-sessions)\/?.*/i
const authLimiter = rateLimit({
  windowMs: config.authRateLimitWindowMs,
  max: config.authRateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !AUTH_SENSITIVE_PATHS.test(req.path),
})
app.use('/api/auth/ba', authLimiter)

// 4. Sign-up guard blocks public registration in both modes
app.use('/api/auth/ba', signUpGuard())

// 5. Better Auth node handler mounted on narrower prefix
app.all('/api/auth/ba/*splat', (req, res) => {
  void handler(req, res)
})

// 6. Middlewares that apply to all other routes
app.use(express.json({ limit: '256kb' }))
app.use(express.urlencoded({ extended: true, limit: '256kb' }))

app.use(requestLogger)

const limiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  // Auth routes, Backup Key client routes, and Tasks Agent Key routes have their own dedicated limiters.
  skip: (req) =>
    req.path.startsWith('/api/auth/ba') ||
    isBackupClientPath(req.path) ||
    (isTasksAgentPath(req.path) && isAgentKeyBearerRequest(req)),
})
app.use(limiter)

// 7. API Router
app.use('/api', apiRouter)

app.use(notFoundHandler)
app.use(errorHandler)

export { app }
