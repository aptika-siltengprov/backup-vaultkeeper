import type { MonitorState } from './monitor.js'
import { type Incident, type RawIncident, mapUptimeIncidentResponse } from './incident.js'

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
  heartbeatAgeSeconds: number | null
  lastHeartbeatAt: string | null
  lastExecutionAt: string | null
}

export interface SelfMonitoringDiagnostics {
  scheduler: SelfMonitoringComponentStatus
  worker: SelfMonitoringComponentStatus
  queueDepth: number
  maxQueueDelaySeconds: number | null
  lastExecutionTimestamp: string | null
}

export interface SslExpiryWarning {
  monitorId: number
  monitorName: string
  targetHost: string
  targetPort: number | null
  sslDaysRemaining: number
  sslExpiresAt: string | null
}

export interface ResponseTimeTrendPoint {
  hourBucket: string
  avgResponseMs: number
}

export interface ProjectHealthSummary {
  id: number
  name: string
  slug: string
  healthState: MonitorState
  totalMonitors: number
}

export interface UptimeOverview {
  fleetCounts: FleetStateCounts
  fleetUptimePct: number | null
  projectSummaries: ProjectHealthSummary[]
  activeIncidents: Incident[]
  recentRecoveries: Incident[]
  sslWarnings: SslExpiryWarning[]
  responseTimeTrends: ResponseTimeTrendPoint[]
  selfMonitoring: SelfMonitoringDiagnostics
}

export interface RawSelfMonitoringComponentStatus {
  healthy: boolean
  heartbeat_age_seconds: number | null
  last_heartbeat_at: string | null
  last_execution_at: string | null
}

export interface RawSelfMonitoringDiagnostics {
  scheduler: RawSelfMonitoringComponentStatus
  worker: RawSelfMonitoringComponentStatus
  queue_depth: number
  max_queue_delay_seconds: number | null
  last_execution_timestamp: string | null
}

export interface RawSslExpiryWarning {
  monitor_id: number
  monitor_name: string
  target_host: string
  target_port: number | null
  ssl_days_remaining: number
  ssl_expires_at: string | null
}

export interface RawResponseTimeTrendPoint {
  hour_bucket: string
  avg_response_ms: number
}

export interface RawProjectHealthSummary {
  id: number
  name: string
  slug: string
  health_state: MonitorState
  total_monitors: number
}

export interface RawUptimeOverviewResponse {
  fleet_counts: FleetStateCounts
  fleet_uptime_pct: number | null
  project_summaries: RawProjectHealthSummary[]
  active_incidents: RawIncident[]
  recent_recoveries: RawIncident[]
  ssl_warnings: RawSslExpiryWarning[]
  response_time_trends: RawResponseTimeTrendPoint[]
  self_monitoring: RawSelfMonitoringDiagnostics
}

export function mapUptimeOverviewResponse(raw: RawUptimeOverviewResponse): UptimeOverview {
  return {
    fleetCounts: raw.fleet_counts,
    fleetUptimePct: raw.fleet_uptime_pct,
    projectSummaries: (raw.project_summaries || []).map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      healthState: p.health_state,
      totalMonitors: p.total_monitors,
    })),
    activeIncidents: (raw.active_incidents || []).map(mapUptimeIncidentResponse),
    recentRecoveries: (raw.recent_recoveries || []).map(mapUptimeIncidentResponse),
    sslWarnings: (raw.ssl_warnings || []).map((w) => ({
      monitorId: w.monitor_id,
      monitorName: w.monitor_name,
      targetHost: w.target_host,
      targetPort: w.target_port,
      sslDaysRemaining: w.ssl_days_remaining,
      sslExpiresAt: w.ssl_expires_at,
    })),
    responseTimeTrends: (raw.response_time_trends || []).map((t) => ({
      hourBucket: t.hour_bucket,
      avgResponseMs: t.avg_response_ms,
    })),
    selfMonitoring: {
      scheduler: {
        healthy: raw.self_monitoring.scheduler.healthy,
        heartbeatAgeSeconds: raw.self_monitoring.scheduler.heartbeat_age_seconds,
        lastHeartbeatAt: raw.self_monitoring.scheduler.last_heartbeat_at,
        lastExecutionAt: raw.self_monitoring.scheduler.last_execution_at,
      },
      worker: {
        healthy: raw.self_monitoring.worker.healthy,
        heartbeatAgeSeconds: raw.self_monitoring.worker.heartbeat_age_seconds,
        lastHeartbeatAt: raw.self_monitoring.worker.last_heartbeat_at,
        lastExecutionAt: raw.self_monitoring.worker.last_execution_at,
      },
      queueDepth: raw.self_monitoring.queue_depth,
      maxQueueDelaySeconds: raw.self_monitoring.max_queue_delay_seconds,
      lastExecutionTimestamp: raw.self_monitoring.last_execution_timestamp,
    },
  }
}
