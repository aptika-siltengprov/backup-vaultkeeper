import type { MonitorState } from './monitors.schemas.js'
import type { IncidentRecord } from './incidents.schemas.js'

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
  rawWindow?: RawChecksWindow
  hourlyWindow?: HourlyRollupsWindow
  rollupWindow?: HourlyRollupsWindow
}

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
