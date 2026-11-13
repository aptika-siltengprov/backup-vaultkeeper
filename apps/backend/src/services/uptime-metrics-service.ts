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

export type RawChecksWindow = '24h' | '7d' | '14d'
export type HourlyRollupsWindow = '30d' | '90d' | '1y'

export interface MonitorMetricsOptions {
  now?: Date
  rawWindow?: RawChecksWindow
  hourlyWindow?: HourlyRollupsWindow
  rawLimit?: number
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

export function calculateBatchAvailability(
  monitorIds: number[],
  sinceIso: string,
): Map<number, number> {
  const uptimeByMonitorId = new Map<number, number>()
  if (monitorIds.length === 0) {
    return uptimeByMonitorId
  }

  const flooredHourIso = floorToHourIso(sinceIso)
  const placeholders = monitorIds.map(() => '?').join(', ')

  // 1. From hourly metrics
  const hourlyRows = db
    .prepare(
      `SELECT
         monitor_id,
         SUM(total_checks) AS total,
         SUM(up_checks + degraded_checks) AS up
       FROM uptime_hourly_metrics
       WHERE monitor_id IN (${placeholders}) AND hour_bucket >= ?
       GROUP BY monitor_id`,
    )
    .all(...monitorIds, flooredHourIso) as Array<{
    monitor_id: number
    total: number | null
    up: number | null
  }>

  for (const h of hourlyRows) {
    if (h.total && h.total > 0) {
      uptimeByMonitorId.set(h.monitor_id, Math.round(((h.up ?? 0) / h.total) * 10000) / 100)
    }
  }

  // 2. Fallback to raw checks for monitors without hourly metrics in window
  const missingHourlyIds = monitorIds.filter((id) => !uptimeByMonitorId.has(id))
  if (missingHourlyIds.length > 0) {
    const rawPlaceholders = missingHourlyIds.map(() => '?').join(', ')
    const rawRows = db
      .prepare(
        `SELECT
           monitor_id,
           COUNT(*) AS total,
           SUM(CASE WHEN state IN ('UP', 'DEGRADED') THEN 1 ELSE 0 END) AS up
         FROM uptime_check_results
         WHERE monitor_id IN (${rawPlaceholders}) AND checked_at >= ?
         GROUP BY monitor_id`,
      )
      .all(...missingHourlyIds, sinceIso) as Array<{
      monitor_id: number
      total: number
      up: number | null
    }>

    for (const rw of rawRows) {
      if (rw.total > 0) {
        uptimeByMonitorId.set(rw.monitor_id, Math.round(((rw.up ?? 0) / rw.total) * 10000) / 100)
      }
    }
  }

  return uptimeByMonitorId
}

export function calculateAvailability(options: CalculateAvailabilityOptions): number | null {
  if (options.monitorId !== undefined) {
    const batch = calculateBatchAvailability([options.monitorId], options.sinceIso)
    return batch.get(options.monitorId) ?? null
  }

  const flooredHourIso = floorToHourIso(options.sinceIso)

  // First query hourly metrics
  const hourlyQuery = `
    SELECT
      SUM(total_checks) AS total,
      SUM(up_checks) AS up,
      SUM(degraded_checks) AS degraded
    FROM uptime_hourly_metrics
    WHERE hour_bucket >= ?
  `
  const hourlyParams: unknown[] = [flooredHourIso]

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
  const rawQuery = `
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN state IN ('UP', 'DEGRADED') THEN 1 ELSE 0 END) AS up
    FROM uptime_check_results
    WHERE checked_at >= ?
  `
  const rawParams: unknown[] = [options.sinceIso]

  const rawSum = db.prepare(rawQuery).get(...rawParams) as { total: number; up: number | null }

  if (rawSum && rawSum.total > 0) {
    const up = rawSum.up ?? 0
    return Math.round((up / rawSum.total) * 10000) / 100
  }

  return null
}

export function getMonitorMetrics(
  monitorId: number,
  optionsOrNow: MonitorMetricsOptions | Date = new Date(),
): MonitorMetricsResponse {
  const options: MonitorMetricsOptions =
    optionsOrNow instanceof Date ? { now: optionsOrNow } : optionsOrNow
  const now = options.now ?? new Date()
  const rawWindow = options.rawWindow ?? '24h'
  const hourlyWindow = options.hourlyWindow ?? '30d'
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

  // Determine window start for raw checks (24h, 7d, 14d)
  let rawWindowMs = 24 * 60 * 60 * 1000
  if (rawWindow === '7d') rawWindowMs = 7 * 24 * 60 * 60 * 1000
  else if (rawWindow === '14d') rawWindowMs = 14 * 24 * 60 * 60 * 1000
  const rawSinceIso = new Date(nowMs - rawWindowMs).toISOString()

  // Determine window start for hourly rollups (30d, 90d, 1y)
  let hourlyWindowMs = 30 * 24 * 60 * 60 * 1000
  if (hourlyWindow === '90d') hourlyWindowMs = 90 * 24 * 60 * 60 * 1000
  else if (hourlyWindow === '1y') hourlyWindowMs = 365 * 24 * 60 * 60 * 1000
  const hourlySinceIso = floorToHourIso(new Date(nowMs - hourlyWindowMs).toISOString())

  // Availability statistics
  const availability: AvailabilityStats = {
    uptime_24h: calculateAvailability({ monitorId, sinceIso: iso24h }),
    uptime_7d: calculateAvailability({ monitorId, sinceIso: iso7d }),
    uptime_30d: calculateAvailability({ monitorId, sinceIso: iso30d }),
    uptime_1y: calculateAvailability({ monitorId, sinceIso: iso1y }),
  }

  // Raw checks (filtered by rawWindow)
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

  // Hourly rollups (filtered by hourlyWindow)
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
    .filter((v) => typeof v === 'number' && Number.isFinite(v))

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
  let minResponse: number | null = null
  let maxResponse: number | null = null
  let avgResponse: number | null = null
  let p95Response: number | null = null

  if (latencies.length > 0) {
    minResponse = Math.min(...latencies)
    maxResponse = Math.max(...latencies)
    avgResponse =
      Math.round((latencies.reduce((sum, val) => sum + val, 0) / latencies.length) * 100) / 100

    p95Response = computeP95(latencies)
  }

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
    minResponse,
    maxResponse,
    avgResponse,
    p95Response,
  )
}
