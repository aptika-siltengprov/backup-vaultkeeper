export interface SchedulerHealth {
  status: 'ok' | 'stale' | 'unknown'
  lastTickAt: string | null
  lastTickDurationMs: number | null
}

export interface HealthResponse {
  status: 'ok' | 'error'
  uptime: number
  timestamp: string
  scheduler: SchedulerHealth
}
