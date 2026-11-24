import { db } from '../../db.js'
import type { HealthResponse, SchedulerHealth } from './health.schemas.js'

const SCHEDULER_STALE_THRESHOLD_MS = 3 * 60_000

interface HeartbeatRow {
  last_tick_at: string
  last_tick_duration_ms: number
  status: string
}

function getSchedulerHealth(): SchedulerHealth {
  try {
    const row = db
      .prepare(
        'SELECT last_tick_at, last_tick_duration_ms, status FROM process_heartbeats WHERE process_name = ?',
      )
      .get('scheduler') as HeartbeatRow | undefined

    if (!row) {
      return { status: 'unknown', lastTickAt: null, lastTickDurationMs: null }
    }

    const ageMs = Date.now() - Date.parse(row.last_tick_at)
    const status =
      ageMs > SCHEDULER_STALE_THRESHOLD_MS ? 'stale' : row.status === 'error' ? 'error' : 'ok'

    return {
      status,
      lastTickAt: row.last_tick_at,
      lastTickDurationMs: row.last_tick_duration_ms,
    }
  } catch {
    return { status: 'unknown', lastTickAt: null, lastTickDurationMs: null }
  }
}

export function getHealthStatus(): HealthResponse {
  return {
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    scheduler: getSchedulerHealth(),
  }
}
