import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { config } from './config/index.js'
import { apiRouter } from './routes/index.js'
import { errorHandler } from './middlewares/error-handler.js'
import { notFoundHandler } from './middlewares/not-found-handler.js'
import { requestLogger } from './middlewares/request-logger.js'
import { handler } from './services/auth-service.js'
import { signUpGuard } from './middlewares/signup-guard.js'
import { initDatabase } from './services/db-init-service.js'
import path from 'node:path'

// Initialize database schema
initDatabase()

const app = express()

// Serve uploads directory statically
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')))

// 1. CORS runs first with credentials: true
app.use(cors({ origin: config.corsOrigin, credentials: true }))

// 2. Sign-up guard blocks public registration in full mode
app.use('/api/auth/ba', signUpGuard(config.authMode))

// 3. Better Auth node handler mounted on narrower prefix
app.all('/api/auth/ba/*splat', (req, res) => {
  void handler(req, res)
})

// 4. Middlewares that apply to all other routes (and auth config)
app.use(helmet())
app.use(express.json({ limit: '10kb' }))
app.use(express.urlencoded({ extended: true, limit: '10kb' }))

app.use(requestLogger)

const limiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
})
app.use(limiter)

// 5. API Router
app.use('/api', apiRouter)

app.use(notFoundHandler)
app.use(errorHandler)

export { app }
