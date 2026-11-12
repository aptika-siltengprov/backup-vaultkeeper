import { db } from '../db.js'
import { AppError } from '../utils/app-error.js'

export interface LatencyStats {
  current: number | null
  avg: number | null
  min: number | null
  max: number | null
  p95: number | null
}

export interface AvailabilityStats {
  uptime_24h: number | null
  uptime_7d: number | null
  uptime_30d: number | null
  uptime_1y: number | null
}

export interface RawCheckResultRecord {
  id: number
  monitor_id: number
  state: 'UP' | 'DEGRADED' | 'DOWN'
  status_code: number | null
  response_time_ms: number
  dns_time_ms: number | null
  tcp_time_ms: number | null
  tls_time_ms: number | null
  ttfb_ms: number | null
  response_size_bytes: number | null
  assertions_result: unknown[] | null
  error_message: string | null
  checked_at: string
}

export interface HourlyRollupRecord {
  monitor_id: number
  hour_bucket: string
  total_checks: number
  up_checks: number
  degraded_checks: number
  down_checks: number
  uptime_pct: number
  min_response_ms: number | null
  max_response_ms: number | null
  avg_response_ms: number | null
  p95_response_ms: number | null
}

export interface MonitorMetricsResponse {
  monitor_id: number
  availability: AvailabilityStats
  latency: LatencyStats
  raw_checks: RawCheckResultRecord[]
  hourly_rollups: HourlyRollupRecord[]
}

export function computeP95(latencies: number[]): number | null {
  if (latencies.length === 0) return null
  const sorted = [...latencies].sort((a, b) => a - b)
  const rank = Math.ceil(0.95 * sorted.length) - 1
  return sorted[Math.max(0, rank)] ?? null
}

export function floorToHourIso(isoString: string): string {
  const d = new Date(isoString)
  d.setUTCMinutes(0, 0, 0)
  return d.toISOString()
}

export interface CalculateAvailabilityOptions {
  monitorId?: number
  sinceIso: string
}

export function calculateAvailability(options: CalculateAvailabilityOptions): number | null {
  const flooredHourIso = floorToHourIso(options.sinceIso)

  // First query hourly metrics
  let hourlyQuery = `
    SELECT
      SUM(total_checks) AS total,
      SUM(up_checks) AS up,
      SUM(degraded_checks) AS degraded
    FROM uptime_hourly_metrics
    WHERE hour_bucket >= ?
  `
  const hourlyParams: unknown[] = [flooredHourIso]
  if (options.monitorId !== undefined) {
    hourlyQuery = `
      SELECT
        SUM(total_checks) AS total,
        SUM(up_checks) AS up,
        SUM(degraded_checks) AS degraded
      FROM uptime_hourly_metrics
      WHERE monitor_id = ? AND hour_bucket >= ?
    `
    hourlyParams.unshift(options.monitorId)
  }

  const hourlySum = db.prepare(hourlyQuery).get(...hourlyParams) as {
    total: number | null
    up: number | null
    degraded: number | null
  }

  if (hourlySum && hourlySum.total && hourlySum.total > 0) {
    const total = hourlySum.total
    const up = (hourlySum.up ?? 0) + (hourlySum.degraded ?? 0)
    return Math.round((up / total) * 10000) / 100
  }

  // Fallback to raw checks if hourly metrics not aggregated yet
  let rawQuery = `
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN state IN ('UP', 'DEGRADED') THEN 1 ELSE 0 END) AS up
    FROM uptime_check_results
    WHERE checked_at >= ?
  `
  const rawParams: unknown[] = [options.sinceIso]
  if (options.monitorId !== undefined) {
    rawQuery = `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN state IN ('UP', 'DEGRADED') THEN 1 ELSE 0 END) AS up
      FROM uptime_check_results
      WHERE monitor_id = ? AND checked_at >= ?
    `
    rawParams.unshift(options.monitorId)
  }

  const rawSum = db.prepare(rawQuery).get(...rawParams) as { total: number; up: number | null }

  if (rawSum && rawSum.total > 0) {
    const up = rawSum.up ?? 0
    return Math.round((up / rawSum.total) * 10000) / 100
  }

  return null
}

export function getMonitorMetrics(
  monitorId: number,
  now: Date = new Date(),
): MonitorMetricsResponse {
  const monitor = db
    .prepare('SELECT id, last_response_time_ms FROM uptime_monitors WHERE id = ?')
    .get(monitorId) as { id: number; last_response_time_ms: number | null } | undefined

  if (!monitor) {
    throw new AppError('Monitor not found', 404)
  }

  const nowMs = now.getTime()
  const iso24h = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString()
  const iso7d = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString()
  const iso30d = new Date(nowMs - 30 * 24 * 60 * 60 * 1000).toISOString()
  const iso1y = new Date(nowMs - 365 * 24 * 60 * 60 * 1000).toISOString()

  // Availability statistics
  const availability: AvailabilityStats = {
    uptime_24h: calculateAvailability({ monitorId, sinceIso: iso24h }),
    uptime_7d: calculateAvailability({ monitorId, sinceIso: iso7d }),
    uptime_30d: calculateAvailability({ monitorId, sinceIso: iso30d }),
    uptime_1y: calculateAvailability({ monitorId, sinceIso: iso1y }),
  }

  // Raw checks (recent 100)
  interface DbCheckRow {
    id: number
    monitor_id: number
    state: 'UP' | 'DEGRADED' | 'DOWN'
    status_code: number | null
    response_time_ms: number
    dns_time_ms: number | null
    tcp_time_ms: number | null
    tls_time_ms: number | null
    ttfb_ms: number | null
    response_size_bytes: number | null
    assertions_result_json: string | null
    error_message: string | null
    checked_at: string
  }

  const rawRows = db
    .prepare(
      `
      SELECT id, monitor_id, state, status_code, response_time_ms, dns_time_ms,
             tcp_time_ms, tls_time_ms, ttfb_ms, response_size_bytes,
             assertions_result_json, error_message, checked_at
      FROM uptime_check_results
      WHERE monitor_id = ?
      ORDER BY checked_at DESC
      LIMIT 100
    `,
    )
    .all(monitorId) as DbCheckRow[]

  const raw_checks: RawCheckResultRecord[] = rawRows.map((r) => {
    let assertions_result: unknown[] | null = null
    if (r.assertions_result_json) {
      try {
        assertions_result = JSON.parse(r.assertions_result_json) as unknown[]
      } catch {
        assertions_result = null
      }
    }
    return {
      id: r.id,
      monitor_id: r.monitor_id,
      state: r.state,
      status_code: r.status_code,
      response_time_ms: r.response_time_ms,
      dns_time_ms: r.dns_time_ms,
      tcp_time_ms: r.tcp_time_ms,
      tls_time_ms: r.tls_time_ms,
      ttfb_ms: r.ttfb_ms,
      response_size_bytes: r.response_size_bytes,
      assertions_result,
      error_message: r.error_message,
      checked_at: r.checked_at,
    }
  })

  // Hourly rollups
  const hourly_rollups = db
    .prepare(
      `
      SELECT monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
             uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
      FROM uptime_hourly_metrics
      WHERE monitor_id = ?
      ORDER BY hour_bucket ASC
    `,
    )
    .all(monitorId) as HourlyRollupRecord[]

  // Latency statistics over 24-hour window
  const latencies24h = (
    db
      .prepare(
        `
        SELECT response_time_ms
        FROM uptime_check_results
        WHERE monitor_id = ? AND checked_at >= ?
        ORDER BY checked_at DESC
      `,
      )
      .all(monitorId, iso24h) as Array<{ response_time_ms: number }>
  )
    .map((r) => r.response_time_ms)
    .filter((v) => typeof v === 'number' && !isNaN(v))

  let min: number | null = null
  let max: number | null = null
  let avg: number | null = null
  let p95: number | null = null

  if (latencies24h.length > 0) {
    min = Math.min(...latencies24h)
    max = Math.max(...latencies24h)
    avg = Math.round((latencies24h.reduce((a, b) => a + b, 0) / latencies24h.length) * 100) / 100
    p95 = computeP95(latencies24h)
  }

  const current =
    rawRows.length > 0 ? rawRows[0].response_time_ms : (monitor.last_response_time_ms ?? null)

  const latency: LatencyStats = {
    current,
    avg,
    min,
    max,
    p95,
  }

  return {
    monitor_id: monitorId,
    availability,
    latency,
    raw_checks,
    hourly_rollups,
  }
}
