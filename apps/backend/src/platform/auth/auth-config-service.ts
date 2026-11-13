import { config } from '../../config/index.js'
import type { AuthConfigResponse } from './auth.schemas.js'

export function getAuthConfig(): AuthConfigResponse {
  return {
    mode: config.authMode,
  }
}
