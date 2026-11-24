export interface SchedulerHealth {
  status: 'ok' | 'stale' | 'error' | 'unknown'
  lastTickAt: string | null
  lastTickDurationMs: number | null
}

export interface HealthResponse {
  status: 'ok' | 'error'
  uptime: number
  timestamp: string
  scheduler: SchedulerHealth
}
