import { db } from '../db.js'
import { computeProjectHealth } from './uptime-projects-service.js'
import { listIncidents } from './uptime-incidents-service.js'
import type { MonitorState, IncidentRecord } from '../types/uptime-schemas.js'

export interface FleetStateCounts {
  up: number
  degraded: number
  down: number
  unknown: number
  paused: number
  total: number
}

export interface SelfMonitoringComponentStatus {
  healthy: boolean
  heartbeat_age_seconds: number | null
  last_heartbeat_at: string | null
  last_execution_at: string | null
}

export interface SelfMonitoringDiagnostics {
  scheduler: SelfMonitoringComponentStatus
  worker: SelfMonitoringComponentStatus
  queue_depth: number
  max_queue_delay_seconds: number | null
  last_execution_timestamp: string | null
}

export interface SslExpiryWarning {
  monitor_id: number
  monitor_name: string
  target_host: string
  target_port: number | null
  ssl_days_remaining: number
  ssl_expires_at: string | null
}

export interface ResponseTimeTrendPoint {
  hour_bucket: string
  avg_response_ms: number
}

export interface ProjectHealthSummary {
  id: number
  name: string
  slug: string
  health_state: MonitorState
  total_monitors: number
}

export interface UptimeOverviewResponse {
  fleet_counts: FleetStateCounts
  fleet_uptime_pct: number | null
  project_summaries: ProjectHealthSummary[]
  active_incidents: IncidentRecord[]
  recent_recoveries: IncidentRecord[]
  ssl_warnings: SslExpiryWarning[]
  response_time_trends: ResponseTimeTrendPoint[]
  self_monitoring: SelfMonitoringDiagnostics
}

export function getUptimeOverview(now: Date = new Date()): UptimeOverviewResponse {
  const nowMs = now.getTime()
  const iso24h = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString()

  // 1. Fleet State Counts
  const stateRows = db
    .prepare(
      `
      SELECT state, COUNT(*) as count
      FROM uptime_monitors
      GROUP BY state
    `,
    )
    .all() as Array<{ state: MonitorState; count: number }>

  const counts: Record<MonitorState, number> = {
    UP: 0,
    DEGRADED: 0,
    DOWN: 0,
    UNKNOWN: 0,
    PAUSED: 0,
  }

  let totalMonitors = 0
  for (const row of stateRows) {
    if (counts[row.state] !== undefined) {
      counts[row.state] = row.count
    }
    totalMonitors += row.count
  }

  const fleet_counts: FleetStateCounts = {
    up: counts.UP,
    degraded: counts.DEGRADED,
    down: counts.DOWN,
    unknown: counts.UNKNOWN,
    paused: counts.PAUSED,
    total: totalMonitors,
  }

  // 2. Fleet 24h Uptime Percentage
  let fleet_uptime_pct: number | null = null
  const hourlySum = db
    .prepare(
      `
      SELECT
        SUM(total_checks) AS total,
        SUM(up_checks) AS up,
        SUM(degraded_checks) AS degraded
      FROM uptime_hourly_metrics
      WHERE hour_bucket >= ?
    `,
    )
    .get(iso24h) as {
    total: number | null
    up: number | null
    degraded: number | null
  }

  if (hourlySum && hourlySum.total && hourlySum.total > 0) {
    const total = hourlySum.total
    const up = (hourlySum.up ?? 0) + (hourlySum.degraded ?? 0)
    fleet_uptime_pct = Math.round((up / total) * 10000) / 100
  } else {
    // Fallback to raw checks in last 24h
    const rawSum = db
      .prepare(
        `
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN state IN ('UP', 'DEGRADED') THEN 1 ELSE 0 END) AS up
        FROM uptime_check_results
        WHERE checked_at >= ?
      `,
      )
      .get(iso24h) as { total: number; up: number | null }

    if (rawSum && rawSum.total > 0) {
      const up = rawSum.up ?? 0
      fleet_uptime_pct = Math.round((up / rawSum.total) * 10000) / 100
    }
  }

  // 3. Project health summaries
  const projectRows = db
    .prepare(
      `
      SELECT p.id, p.name, p.slug, COUNT(m.id) as total_monitors
      FROM uptime_projects p
      LEFT JOIN uptime_monitors m ON p.id = m.project_id
      GROUP BY p.id
      ORDER BY p.name ASC
    `,
    )
    .all() as Array<{
    id: number
    name: string
    slug: string
    total_monitors: number
  }>

  const project_summaries: ProjectHealthSummary[] = projectRows.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    health_state: computeProjectHealth(p.id),
    total_monitors: p.total_monitors,
  }))

  // 4. Incidents
  const active_incidents = listIncidents({ status: 'open' })

  const recoveryRows = db
    .prepare(
      `
      SELECT i.*, m.name AS monitor_name, m.project_id, p.name AS project_name, m.service_id, s.name AS service_name
      FROM uptime_incidents i
      JOIN uptime_monitors m ON i.monitor_id = m.id
      JOIN uptime_projects p ON m.project_id = p.id
      JOIN uptime_services s ON m.service_id = s.id
      WHERE i.status = 'resolved'
      ORDER BY i.resolved_at DESC
      LIMIT 10
    `,
    )
    .all() as IncidentRecord[]

  const recent_recoveries = recoveryRows

  // 5. SSL Warnings
  const sslWarningRows = db
    .prepare(
      `
      SELECT
        id AS monitor_id,
        name AS monitor_name,
        target_host,
        target_port,
        ssl_days_remaining,
        ssl_expires_at
      FROM uptime_monitors
      WHERE ssl_days_remaining IS NOT NULL
        AND ssl_days_remaining <= COALESCE(ssl_warn_days, 14)
      ORDER BY ssl_days_remaining ASC
    `,
    )
    .all() as SslExpiryWarning[]

  const ssl_warnings = sslWarningRows

  // 6. Response Time Trends (fleet hourly averages over 24h)
  const trendRows = db
    .prepare(
      `
      SELECT hour_bucket, ROUND(AVG(avg_response_ms), 2) AS avg_response_ms
      FROM uptime_hourly_metrics
      WHERE hour_bucket >= ? AND avg_response_ms IS NOT NULL
      GROUP BY hour_bucket
      ORDER BY hour_bucket ASC
    `,
    )
    .all(iso24h) as ResponseTimeTrendPoint[]

  const response_time_trends = trendRows

  // 7. Self-Monitoring Diagnostics
  interface HeartbeatRow {
    component: 'scheduler' | 'worker'
    last_heartbeat_at: string
    last_execution_at: string | null
  }

  const heartbeats = db
    .prepare(
      `
      SELECT component, last_heartbeat_at, last_execution_at
      FROM uptime_system_heartbeats
    `,
    )
    .all() as HeartbeatRow[]

  const schedHb = heartbeats.find((h) => h.component === 'scheduler')
  const workerHb = heartbeats.find((h) => h.component === 'worker')

  function evaluateHeartbeat(
    row: HeartbeatRow | undefined,
    maxThresholdSeconds: number,
  ): SelfMonitoringComponentStatus {
    if (!row) {
      return {
        healthy: false,
        heartbeat_age_seconds: null,
        last_heartbeat_at: null,
        last_execution_at: null,
      }
    }

    const ageSeconds = Math.max(
      0,
      Math.floor((nowMs - new Date(row.last_heartbeat_at).getTime()) / 1000),
    )
    return {
      healthy: ageSeconds <= maxThresholdSeconds,
      heartbeat_age_seconds: ageSeconds,
      last_heartbeat_at: row.last_heartbeat_at,
      last_execution_at: row.last_execution_at,
    }
  }

  // Scheduler ticks every 10s -> threshold 30s
  const schedulerStatus = evaluateHeartbeat(schedHb, 30)
  // Worker polls continuously -> threshold 60s
  const workerStatus = evaluateHeartbeat(workerHb, 60)

  const queueCountRow = db.prepare('SELECT COUNT(*) AS count FROM uptime_check_queue').get() as {
    count: number
  }
  const queue_depth = queueCountRow.count

  const oldestPending = db
    .prepare(
      `
      SELECT MIN(scheduled_at) AS oldest
      FROM uptime_check_queue
      WHERE status = 'pending'
    `,
    )
    .get() as { oldest: string | null }

  let max_queue_delay_seconds: number | null = null
  if (oldestPending && oldestPending.oldest) {
    max_queue_delay_seconds = Math.max(
      0,
      Math.floor((nowMs - new Date(oldestPending.oldest).getTime()) / 1000),
    )
  }

  // Last execution timestamp across worker heartbeat and raw check results
  const latestCheck = db
    .prepare('SELECT MAX(checked_at) AS latest FROM uptime_check_results')
    .get() as { latest: string | null }

  const candidates = [
    workerStatus.last_execution_at,
    schedulerStatus.last_execution_at,
    latestCheck?.latest ?? null,
  ].filter((t): t is string => Boolean(t))

  let last_execution_timestamp: string | null = null
  if (candidates.length > 0) {
    candidates.sort()
    last_execution_timestamp = candidates[candidates.length - 1]
  }

  const self_monitoring: SelfMonitoringDiagnostics = {
    scheduler: schedulerStatus,
    worker: workerStatus,
    queue_depth,
    max_queue_delay_seconds,
    last_execution_timestamp,
  }

  return {
    fleet_counts,
    fleet_uptime_pct,
    project_summaries,
    active_incidents,
    recent_recoveries,
    ssl_warnings,
    response_time_trends,
    self_monitoring,
  }
}
