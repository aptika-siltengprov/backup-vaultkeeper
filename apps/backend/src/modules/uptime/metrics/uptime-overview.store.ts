import { db } from '../../../db.js'
import { computeAggregateHealth } from '../projects/uptime-projects.domain.js'
import { listIncidents } from '../incidents/uptime-incidents.store.js'
import { calculateAvailability } from './uptime-metrics.store.js'
import { floorToHourIso } from './uptime-metrics.domain.js'
import { evaluateHeartbeat } from './uptime-overview.domain.js'
import type { MonitorState } from '../schemas/monitors.schemas.js'
import type {
  FleetStateCounts,
  ProjectHealthSummary,
  SslExpiryWarning,
  ResponseTimeTrendPoint,
  SelfMonitoringDiagnostics,
  UptimeOverviewResponse,
} from '../schemas/metrics.schemas.js'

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
  const fleet_uptime_pct = calculateAvailability({ sinceIso: iso24h })

  // 3. Project health summaries (batch query for critical monitor states to avoid N+1)
  const projectRows = db
    .prepare(
      `
      SELECT p.id, p.name, p.key, COUNT(m.id) as total_monitors
      FROM projects p
      LEFT JOIN uptime_monitors m ON p.id = m.project_id
      WHERE p.archived_at IS NULL
      GROUP BY p.id
      ORDER BY p.name ASC
    `,
    )
    .all() as Array<{
    id: number
    name: string
    key: string
    total_monitors: number
  }>

  const criticalStateRows = db
    .prepare(
      `
      SELECT project_id, state
      FROM uptime_monitors
      WHERE critical = 1 AND state != 'PAUSED' AND project_id IS NOT NULL
    `,
    )
    .all() as Array<{ project_id: number; state: MonitorState }>

  const statesByProject = new Map<number, MonitorState[]>()
  for (const row of criticalStateRows) {
    let list = statesByProject.get(row.project_id)
    if (!list) {
      list = []
      statesByProject.set(row.project_id, list)
    }
    list.push(row.state)
  }

  const project_summaries: ProjectHealthSummary[] = projectRows.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.key,
    health_state: computeAggregateHealth(statesByProject.get(p.id) ?? []),
    total_monitors: p.total_monitors,
  }))

  // 4. Incidents
  const active_incidents = listIncidents({ status: 'open' })

  const recent_recoveries = listIncidents({
    status: 'resolved',
    orderBy: 'resolved_at',
    limit: 10,
  })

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
        AND state != 'PAUSED'
      ORDER BY ssl_days_remaining ASC
    `,
    )
    .all() as SslExpiryWarning[]

  const ssl_warnings = sslWarningRows

  // 6. Response Time Trends (fleet hourly averages weighted by check volume over 24h)
  const floored24h = floorToHourIso(iso24h)
  const trendRows = db
    .prepare(
      `
      SELECT
        hour_bucket,
        ROUND(SUM(avg_response_ms * total_checks) / NULLIF(SUM(total_checks), 0), 2) AS avg_response_ms
      FROM uptime_hourly_metrics
      WHERE hour_bucket >= ? AND avg_response_ms IS NOT NULL
      GROUP BY hour_bucket
      ORDER BY hour_bucket ASC
    `,
    )
    .all(floored24h) as ResponseTimeTrendPoint[]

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

  const schedulerStatus = evaluateHeartbeat(
    schedHb?.last_heartbeat_at,
    schedHb?.last_execution_at,
    30,
    nowMs,
  )
  const workerStatus = evaluateHeartbeat(
    workerHb?.last_heartbeat_at,
    workerHb?.last_execution_at,
    60,
    nowMs,
  )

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
