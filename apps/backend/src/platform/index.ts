export { healthRouter } from './health/health.routes.js'
export { getHealthStatus } from './health/health-service.js'
export type { HealthResponse } from './health/health.schemas.js'

export { authRouter } from './auth/auth.routes.js'
export { usersRouter } from './auth/users.routes.js'
export { getAuthConfig } from './auth/auth-config-service.js'
export {
  auth,
  handler as authHandler,
  seedOwner,
  createUser,
  resetPassword,
  listUsers,
  requireAuth,
} from './auth/auth-service.js'
export type {
  AuthConfigResponse,
  UserResponse,
  CreateUserInput,
  ResetPasswordInput,
} from './auth/auth.schemas.js'

export { validateUrlNotSSRF, validateHostNotSSRF, isIPBlocked } from './security/ssrf-guard.js'
export type { SSRFGuardOptions } from './security/ssrf-guard.js'
