import type { HealthResponse } from './health.schemas.js'

export function getHealthStatus(): HealthResponse {
  return {
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }
}
