export type MonitorState = 'UP' | 'DEGRADED' | 'DOWN' | 'UNKNOWN' | 'PAUSED'
export type MonitorType = 'http' | 'tcp' | 'dns' | 'ssl'
export type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved' | 'open'
export type IncidentSeverity = 'down' | 'degraded'
export type IncidentEventType = 'detected' | 'opened' | 'note' | 'recovered' | 'resolved'

export type HttpAssertionType =
  'status_code' | 'keyword_present' | 'keyword_absent' | 'regex' | 'header' | 'jsonpath'

export interface HttpAssertion {
  type: HttpAssertionType | string
  value?: string
  key?: string
  operator?: string
  path?: string
  property?: string
  comparison?: string
  expected?: string | number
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

export interface IncidentEvent {
  id: number
  incidentId: number
  eventType: IncidentEventType
  message: string
  createdAt: string
}

export interface Incident {
  id: number
  monitorId: number
  monitorName?: string
  projectId?: number
  projectName?: string
  serviceId?: number
  serviceName?: string
  title?: string
  cause: string
  severity?: IncidentSeverity
  status: IncidentStatus
  source?: 'auto' | 'manual'
  startedAt: string
  acknowledgedAt: string | null
  resolvedAt: string | null
  durationSeconds: number | null
  events?: IncidentEvent[]
}

export interface LatencyStats {
  current: number | null
  avg: number | null
  min: number | null
  max: number | null
  p95: number | null
}

export interface AvailabilityStats {
  uptime24h: number | null
  uptime7d: number | null
  uptime30d: number | null
  uptime1y: number | null
}

export interface AssertionResultItem {
  type: string
  passed: boolean
  message?: string
  expected?: unknown
  actual?: unknown
}

export interface CheckResult {
  id: number
  monitorId: number
  state: MonitorState
  statusCode: number | null
  responseTimeMs: number
  dnsTimeMs: number | null
  tcpTimeMs: number | null
  tlsTimeMs: number | null
  ttfbMs: number | null
  responseSizeBytes: number | null
  assertionsResult: AssertionResultItem[] | null
  errorMessage: string | null
  checkedAt: string
}

export interface HourlyRollup {
  monitorId: number
  hourBucket: string
  totalChecks: number
  upChecks: number
  degradedChecks: number
  downChecks: number
  uptimePct: number
  minResponseMs: number | null
  maxResponseMs: number | null
  avgResponseMs: number | null
  p95ResponseMs: number | null
}

export interface MonitorMetrics {
  monitorId: number
  availability: AvailabilityStats
  latency: LatencyStats
  rawChecks: CheckResult[]
  hourlyRollups: HourlyRollup[]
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

export interface UptimeService {
  id: number
  projectId: number
  name: string
  slug?: string
  description: string | null
  createdAt: string
  updatedAt: string
  monitorsCount?: number
  healthState?: MonitorState
}

export interface UptimeProject {
  id: number
  name: string
  slug: string
  description: string | null
  createdAt: string
  updatedAt: string
  healthState?: MonitorState
  services: UptimeService[]
  servicesCount?: number
  monitorsCount?: number
}

export interface UptimeMonitor {
  id: number
  projectId?: number
  serviceId: number
  name: string
  type: MonitorType
  state: MonitorState
  intervalSeconds: number
  timeoutMs?: number
  timeoutSeconds: number
  retryAttempts?: number
  retryIntervalMs?: number
  failureThreshold?: number
  degradedThresholdMs?: number | null
  incidentOnDegraded?: boolean
  consecutiveFailures: number
  isPaused: boolean
  isCritical: boolean
  environment?: string | null
  targetUrl?: string | null
  targetHost: string | null
  targetPort: number | null
  httpMethod: string | null
  httpPath: string | null
  httpHeaders?: Record<string, string> | null
  httpBodyType?: 'none' | 'json' | 'raw' | null
  httpAcceptedStatusCodes?: string | null
  httpFollowRedirects?: boolean
  httpMaxRedirects?: number | null
  httpVerifyTls?: boolean
  requestBody: string | null
  requestHeaders: Record<string, string> | null
  authType?: 'none' | 'bearer' | 'api_key' | 'basic'
  authConfig: Record<string, unknown> | null
  expectedStatusCode: number | null
  responseBodyPattern: string | null
  assertions: HttpAssertion[]
  dnsRecordType?: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' | null
  dnsExpectedValue?: string | null
  sslWarnDays?: number | null
  sslDaysRemaining: number | null
  sslExpiresAt: string | null
  lastCheckAt: string | null
  nextCheckAt: string | null
  responseTimeMs?: number | null
  createdAt: string
  updatedAt: string
  tags: string[]
  serviceName?: string
  projectName?: string
  uptimePct24h?: number | null
}

export interface CreateUptimeMonitorInput {
  projectId?: number
  serviceId?: number
  name?: string
  type?: MonitorType
  critical?: boolean
  environment?: string | null
  interval_seconds?: number
  intervalSeconds?: number
  timeout_ms?: number
  retry_attempts?: number
  retry_interval_ms?: number
  failure_threshold?: number
  degraded_threshold_ms?: number | null
  incident_on_degraded?: boolean
  tags?: string[]

  // Target aliases
  target?: string | null
  target_url?: string | null
  target_host?: string | null
  target_port?: number | null

  // HTTP fields
  http_method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD'
  http_headers?: Record<string, string> | null
  http_body_type?: 'none' | 'json' | 'raw'
  http_body?: string | null
  http_accepted_status_codes?: string
  http_follow_redirects?: boolean
  http_max_redirects?: number
  http_verify_tls?: boolean
  auth_type?: 'none' | 'bearer' | 'api_key' | 'basic'
  auth_config?: Record<string, unknown> | null
  assertions?: HttpAssertion[]

  // DNS fields
  dns_record_type?: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS'
  dns_expected_value?: string | null

  // SSL fields
  ssl_warn_days?: number
}

export type UpdateUptimeMonitorInput = Partial<CreateUptimeMonitorInput>

// Raw backend response schemas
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

export interface RawIncidentEvent {
  id: number
  incident_id: number
  event_type: IncidentEventType
  message: string
  created_at: string
}

export interface RawIncident {
  id: number
  monitor_id: number
  monitor_name?: string
  project_id?: number
  project_name?: string
  service_id?: number
  service_name?: string
  title?: string
  cause?: string
  severity?: IncidentSeverity
  status: IncidentStatus
  source?: 'auto' | 'manual'
  started_at: string
  acknowledged_at?: string | null
  resolved_at: string | null
  duration_seconds: number | null
  events?: RawIncidentEvent[]
}

export interface RawCheckResult {
  id: number
  monitor_id: number
  state: MonitorState
  status_code: number | null
  response_time_ms: number
  dns_time_ms: number | null
  tcp_time_ms: number | null
  tls_time_ms: number | null
  ttfb_ms: number | null
  response_size_bytes: number | null
  assertions_result: AssertionResultItem[] | null
  error_message: string | null
  checked_at: string
}

export interface RawHourlyRollup {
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

export interface RawMonitorMetricsResponse {
  monitor_id: number
  availability: {
    uptime_24h: number | null
    uptime_7d: number | null
    uptime_30d: number | null
    uptime_1y: number | null
  }
  latency: LatencyStats
  raw_checks: RawCheckResult[]
  hourly_rollups: RawHourlyRollup[]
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

export interface RawUptimeServiceResponse {
  id: number
  project_id: number
  name: string
  slug?: string
  description: string | null
  created_at: string
  updated_at: string
  monitors_count?: number
  health_state?: MonitorState
}

export interface RawUptimeProjectResponse {
  id: number
  name: string
  slug: string
  description: string | null
  created_at: string
  updated_at: string
  health_state?: MonitorState
  services?: RawUptimeServiceResponse[]
  services_count?: number
  monitors_count?: number
}

export interface RawUptimeMonitorResponse {
  id: number
  project_id?: number
  service_id: number
  name: string
  type: MonitorType
  state: MonitorState
  interval_seconds: number
  timeout_ms?: number
  timeout_seconds?: number
  retry_attempts?: number
  retry_interval_ms?: number
  failure_threshold?: number
  degraded_threshold_ms?: number | null
  incident_on_degraded?: boolean | number
  consecutive_failures: number
  is_paused: number | boolean
  is_critical?: number | boolean
  critical?: number | boolean
  environment?: string | null
  target_url?: string | null
  target_host: string | null
  target_port: number | null
  http_method: string | null
  http_path: string | null
  http_headers?: Record<string, string> | null
  http_body?: string | null
  http_body_type?: 'none' | 'json' | 'raw' | null
  http_accepted_status_codes?: string | null
  http_follow_redirects?: boolean | number
  http_max_redirects?: number | null
  http_verify_tls?: boolean | number
  request_body: string | null
  request_headers: Record<string, string> | null
  auth_type?: 'none' | 'bearer' | 'api_key' | 'basic'
  auth_config: Record<string, unknown> | null
  expected_status_code: number | null
  response_body_pattern: string | null
  assertions: HttpAssertion[]
  dns_record_type?: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' | null
  dns_expected_value?: string | null
  ssl_warn_days?: number | null
  ssl_days_remaining: number | null
  ssl_expires_at: string | null
  last_check_at: string | null
  next_check_at: string | null
  last_checked_at?: string | null
  last_response_time_ms?: number | null
  response_time_ms?: number | null
  created_at: string
  updated_at: string
  tags?: string[]
  service_name?: string
  project_name?: string
  uptime_pct_24h?: number | null
}

export function mapUptimeIncidentResponse(raw: RawIncident): Incident {
  const res: Incident = {
    id: raw.id,
    monitorId: raw.monitor_id,
    cause: raw.cause ?? raw.title ?? '',
    status: raw.status,
    startedAt: raw.started_at,
    acknowledgedAt: raw.acknowledged_at ?? null,
    resolvedAt: raw.resolved_at ?? null,
    durationSeconds: raw.duration_seconds ?? null,
  }
  if (raw.monitor_name !== undefined) res.monitorName = raw.monitor_name
  if (raw.title !== undefined) res.title = raw.title
  if (raw.severity !== undefined) res.severity = raw.severity
  if (raw.source !== undefined) res.source = raw.source
  if (raw.project_id !== undefined) res.projectId = raw.project_id
  if (raw.project_name !== undefined) res.projectName = raw.project_name
  if (raw.service_id !== undefined) res.serviceId = raw.service_id
  if (raw.service_name !== undefined) res.serviceName = raw.service_name
  if (raw.events !== undefined) {
    res.events = raw.events.map((e) => ({
      id: e.id,
      incidentId: e.incident_id,
      eventType: e.event_type,
      message: e.message,
      createdAt: e.created_at,
    }))
  }
  return res
}

export function mapMonitorMetricsResponse(raw: RawMonitorMetricsResponse): MonitorMetrics {
  return {
    monitorId: raw.monitor_id,
    availability: {
      uptime24h: raw.availability.uptime_24h,
      uptime7d: raw.availability.uptime_7d,
      uptime30d: raw.availability.uptime_30d,
      uptime1y: raw.availability.uptime_1y,
    },
    latency: {
      current: raw.latency.current,
      avg: raw.latency.avg,
      min: raw.latency.min,
      max: raw.latency.max,
      p95: raw.latency.p95,
    },
    rawChecks: (raw.raw_checks || []).map((c) => ({
      id: c.id,
      monitorId: c.monitor_id,
      state: c.state,
      statusCode: c.status_code,
      responseTimeMs: c.response_time_ms,
      dnsTimeMs: c.dns_time_ms,
      tcpTimeMs: c.tcp_time_ms,
      tlsTimeMs: c.tls_time_ms,
      ttfbMs: c.ttfb_ms,
      responseSizeBytes: c.response_size_bytes,
      assertionsResult: c.assertions_result,
      errorMessage: c.error_message,
      checkedAt: c.checked_at,
    })),
    hourlyRollups: (raw.hourly_rollups || []).map((h) => ({
      monitorId: h.monitor_id,
      hourBucket: h.hour_bucket,
      totalChecks: h.total_checks,
      upChecks: h.up_checks,
      degradedChecks: h.degraded_checks,
      downChecks: h.down_checks,
      uptimePct: h.uptime_pct,
      minResponseMs: h.min_response_ms,
      maxResponseMs: h.max_response_ms,
      avgResponseMs: h.avg_response_ms,
      p95ResponseMs: h.p95_response_ms,
    })),
  }
}

export function mapUptimeServiceResponse(raw: RawUptimeServiceResponse): UptimeService {
  return {
    id: raw.id,
    projectId: raw.project_id,
    name: raw.name,
    slug: raw.slug,
    description: raw.description,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    monitorsCount: raw.monitors_count,
    healthState: raw.health_state,
  }
}

export function mapUptimeProjectResponse(raw: RawUptimeProjectResponse): UptimeProject {
  const services = (raw.services || []).map(mapUptimeServiceResponse)
  const servicesCount =
    typeof raw.services_count === 'number'
      ? raw.services_count
      : services.length > 0
        ? services.length
        : undefined
  const monitorsCount =
    typeof raw.monitors_count === 'number'
      ? raw.monitors_count
      : services.length > 0
        ? services.reduce((acc, s) => acc + (s.monitorsCount ?? 0), 0)
        : undefined

  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    description: raw.description,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    healthState: raw.health_state,
    services,
    servicesCount,
    monitorsCount,
  }
}

export function mapUptimeMonitorResponse(raw: RawUptimeMonitorResponse): UptimeMonitor {
  return {
    id: raw.id,
    projectId: raw.project_id,
    serviceId: raw.service_id,
    name: raw.name,
    type: raw.type,
    state: raw.state,
    intervalSeconds: raw.interval_seconds,
    timeoutMs: raw.timeout_ms ?? (raw.timeout_seconds ? raw.timeout_seconds * 1000 : 10000),
    timeoutSeconds:
      raw.timeout_seconds ?? (raw.timeout_ms ? Math.round(raw.timeout_ms / 1000) : 10),
    retryAttempts: raw.retry_attempts ?? 1,
    retryIntervalMs: raw.retry_interval_ms ?? 5000,
    failureThreshold: raw.failure_threshold ?? 2,
    degradedThresholdMs: raw.degraded_threshold_ms ?? null,
    incidentOnDegraded: Boolean(raw.incident_on_degraded),
    consecutiveFailures: raw.consecutive_failures,
    isPaused: Boolean(raw.is_paused ?? raw.state === 'PAUSED'),
    isCritical: Boolean(raw.is_critical ?? raw.critical),
    environment: raw.environment ?? null,
    targetUrl: raw.target_url ?? null,
    targetHost: raw.target_host ?? null,
    targetPort: raw.target_port,
    httpMethod: raw.http_method,
    httpPath: raw.http_path,
    httpHeaders: raw.http_headers ?? raw.request_headers ?? null,
    httpBodyType: raw.http_body_type ?? 'none',
    httpAcceptedStatusCodes: raw.http_accepted_status_codes ?? '200-299',
    httpFollowRedirects:
      raw.http_follow_redirects !== undefined ? Boolean(raw.http_follow_redirects) : true,
    httpMaxRedirects: raw.http_max_redirects ?? 10,
    httpVerifyTls: raw.http_verify_tls !== undefined ? Boolean(raw.http_verify_tls) : true,
    requestBody: raw.http_body ?? raw.request_body,
    requestHeaders: raw.http_headers ?? raw.request_headers,
    authType:
      raw.auth_type ??
      (raw.auth_config && typeof raw.auth_config.type === 'string'
        ? (raw.auth_config.type as 'none' | 'bearer' | 'api_key' | 'basic')
        : 'none'),
    authConfig: raw.auth_config,
    expectedStatusCode: raw.expected_status_code,
    responseBodyPattern: raw.response_body_pattern,
    assertions: raw.assertions || [],
    dnsRecordType: raw.dns_record_type ?? null,
    dnsExpectedValue: raw.dns_expected_value ?? null,
    sslWarnDays: raw.ssl_warn_days ?? 14,
    sslDaysRemaining: raw.ssl_days_remaining,
    sslExpiresAt: raw.ssl_expires_at,
    lastCheckAt: raw.last_check_at ?? raw.last_checked_at ?? null,
    nextCheckAt: raw.next_check_at,
    responseTimeMs: raw.last_response_time_ms ?? raw.response_time_ms ?? null,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    tags: raw.tags || [],
    serviceName: raw.service_name,
    projectName: raw.project_name,
    uptimePct24h: raw.uptime_pct_24h ?? null,
  }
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
