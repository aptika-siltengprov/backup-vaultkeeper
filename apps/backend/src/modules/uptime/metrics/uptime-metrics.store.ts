import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import type {
  LatencyStats,
  AvailabilityStats,
  RawCheckResultRecord,
  HourlyRollupRecord,
  MonitorMetricsResponse,
  MonitorMetricsOptions,
} from '../schemas/metrics.schemas.js'
import { floorToHourIso, calculateRollupAverages } from './uptime-metrics.domain.js'
import { calculateAvailability } from './uptime-availability.store.js'

export {
  calculateBatchAvailability,
  calculateAvailability,
  type CalculateAvailabilityOptions,
} from './uptime-availability.store.js'

export function getMonitorMetrics(
  monitorId: number,
  optionsOrNow: (MonitorMetricsOptions & { rawLimit?: number; now?: Date }) | Date = new Date(),
): MonitorMetricsResponse {
  const options = optionsOrNow instanceof Date ? { now: optionsOrNow } : optionsOrNow
  const now = options.now ?? new Date()
  const rawWindow = options.rawWindow ?? '24h'
  const hourlyWindow = options.hourlyWindow ?? options.rollupWindow ?? '30d'
  const rawLimit = options.rawLimit ?? 100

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

  let rawWindowMs = 24 * 60 * 60 * 1000
  if (rawWindow === '7d') rawWindowMs = 7 * 24 * 60 * 60 * 1000
  else if (rawWindow === '14d') rawWindowMs = 14 * 24 * 60 * 60 * 1000
  const rawSinceIso = new Date(nowMs - rawWindowMs).toISOString()

  let hourlyWindowMs = 30 * 24 * 60 * 60 * 1000
  if (hourlyWindow === '90d') hourlyWindowMs = 90 * 24 * 60 * 60 * 1000
  else if (hourlyWindow === '1y') hourlyWindowMs = 365 * 24 * 60 * 60 * 1000
  const hourlySinceIso = floorToHourIso(new Date(nowMs - hourlyWindowMs).toISOString())

  const availability: AvailabilityStats = {
    uptime_24h: calculateAvailability({ monitorId, sinceIso: iso24h }),
    uptime_7d: calculateAvailability({ monitorId, sinceIso: iso7d }),
    uptime_30d: calculateAvailability({ monitorId, sinceIso: iso30d }),
    uptime_1y: calculateAvailability({ monitorId, sinceIso: iso1y }),
  }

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
      WHERE monitor_id = ? AND checked_at >= ?
      ORDER BY checked_at DESC
      LIMIT ?
    `,
    )
    .all(monitorId, rawSinceIso, rawLimit) as DbCheckRow[]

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

  const hourly_rollups = db
    .prepare(
      `
      SELECT monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
             uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
      FROM uptime_hourly_metrics
      WHERE monitor_id = ? AND hour_bucket >= ?
      ORDER BY hour_bucket ASC
    `,
    )
    .all(monitorId, hourlySinceIso) as HourlyRollupRecord[]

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
    .filter((v) => typeof v === 'number' && Number.isFinite(v))

  const stats = calculateRollupAverages(latencies24h)
  const current =
    rawRows.length > 0 ? rawRows[0].response_time_ms : (monitor.last_response_time_ms ?? null)

  const latency: LatencyStats = {
    current,
    avg: stats.avg,
    min: stats.min,
    max: stats.max,
    p95: stats.p95,
  }

  return {
    monitor_id: monitorId,
    availability,
    latency,
    raw_checks,
    hourly_rollups,
  }
}

export interface RecordHourlyRollupInput {
  monitorId: number
  nowIso: string
  state?: 'UP' | 'DEGRADED' | 'DOWN'
  responseTimeMs?: number
}

export function recordHourlyRollup(input: RecordHourlyRollupInput): void {
  const hourBucket = floorToHourIso(input.nowIso)
  const nextD = new Date(hourBucket)
  nextD.setUTCHours(nextD.getUTCHours() + 1)
  const nextHourBucket = nextD.toISOString()

  const samples = db
    .prepare(
      `
      SELECT state, response_time_ms
      FROM uptime_check_results
      WHERE monitor_id = ? AND checked_at >= ? AND checked_at < ?
    `,
    )
    .all(input.monitorId, hourBucket, nextHourBucket) as {
    state: 'UP' | 'DEGRADED' | 'DOWN'
    response_time_ms: number
  }[]

  const totalChecks = samples.length
  const upChecks = samples.filter((s) => s.state === 'UP').length
  const degradedChecks = samples.filter((s) => s.state === 'DEGRADED').length
  const downChecks = samples.filter((s) => s.state === 'DOWN').length
  const uptimePct =
    totalChecks > 0 ? Math.round(((upChecks + degradedChecks) / totalChecks) * 10000) / 100 : 0

  const latencies = samples
    .map((s) => s.response_time_ms)
    .filter((v) => typeof v === 'number' && !isNaN(v))

  const stats = calculateRollupAverages(latencies)

  db.prepare(
    `
    INSERT INTO uptime_hourly_metrics (
      monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
      uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(monitor_id, hour_bucket) DO UPDATE SET
      total_checks = excluded.total_checks,
      up_checks = excluded.up_checks,
      degraded_checks = excluded.degraded_checks,
      down_checks = excluded.down_checks,
      uptime_pct = excluded.uptime_pct,
      min_response_ms = excluded.min_response_ms,
      max_response_ms = excluded.max_response_ms,
      avg_response_ms = excluded.avg_response_ms,
      p95_response_ms = excluded.p95_response_ms
  `,
  ).run(
    input.monitorId,
    hourBucket,
    totalChecks,
    upChecks,
    degradedChecks,
    downChecks,
    uptimePct,
    stats.min,
    stats.max,
    stats.avg,
    stats.p95,
  )
}
