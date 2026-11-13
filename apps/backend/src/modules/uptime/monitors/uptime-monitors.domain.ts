import type {
  MonitorRecord,
  MonitorType,
  MonitorState,
  Assertion,
  HttpBodyType,
  DnsRecordType,
  AuthType,
  UpdateMonitorInput,
} from '../schemas/monitors.schemas.js'
import { decryptAuthConfig, maskAuthConfig } from './uptime-monitors-auth.js'
import { getMonitorTags } from './uptime-tags.store.js'

export interface RawMonitorRow {
  id: number
  project_id: number
  service_id: number
  project_name?: string | null
  service_name?: string | null
  uptime_pct_24h?: number | null
  name: string
  type: string
  state: string
  critical: number
  environment: string | null
  interval_seconds: number
  timeout_ms: number
  retry_attempts: number
  retry_interval_ms: number
  failure_threshold: number
  degraded_threshold_ms: number | null
  incident_on_degraded: number
  target_url: string | null
  target_host: string | null
  target_port: number | null
  http_method: string | null
  http_headers_json: string | null
  http_body: string | null
  http_body_type: string | null
  http_accepted_status_codes: string | null
  http_follow_redirects: number
  http_max_redirects: number
  http_verify_tls: number
  auth_type: string | null
  auth_config_encrypted: string | null
  assertions_json: string | null
  dns_record_type: string | null
  dns_expected_value: string | null
  ssl_warn_days: number | null
  consecutive_failures: number
  last_checked_at: string | null
  last_response_time_ms: number | null
  ssl_expires_at: string | null
  ssl_days_remaining: number | null
  created_at: string
  updated_at: string
}

export function formatMonitorRow(
  row: RawMonitorRow,
  tags?: string[],
  uptimePct24h?: number | null,
): MonitorRecord {
  const decryptedAuth = decryptAuthConfig(row.auth_config_encrypted)
  const maskedAuth = maskAuthConfig(row.auth_type || 'none', decryptedAuth)

  let assertions: Assertion[] = []
  if (row.assertions_json) {
    try {
      assertions = JSON.parse(row.assertions_json) as Assertion[]
    } catch {
      assertions = []
    }
  }

  let httpHeaders: Record<string, string> | null = null
  if (row.http_headers_json) {
    try {
      httpHeaders = JSON.parse(row.http_headers_json) as Record<string, string>
    } catch {
      httpHeaders = null
    }
  }

  const effectiveUptime = uptimePct24h !== undefined ? uptimePct24h : (row.uptime_pct_24h ?? null)

  return {
    id: row.id,
    project_id: row.project_id,
    service_id: row.service_id,
    project_name: row.project_name ?? undefined,
    service_name: row.service_name ?? undefined,
    uptime_pct_24h: effectiveUptime,
    name: row.name,
    type: row.type as MonitorType,
    state: row.state as MonitorState,
    critical: Boolean(row.critical),
    environment: row.environment,
    interval_seconds: row.interval_seconds,
    timeout_ms: row.timeout_ms,
    retry_attempts: row.retry_attempts,
    retry_interval_ms: row.retry_interval_ms,
    failure_threshold: row.failure_threshold,
    degraded_threshold_ms: row.degraded_threshold_ms,
    incident_on_degraded: Boolean(row.incident_on_degraded),
    target_url: row.target_url,
    target_host: row.target_host,
    target_port: row.target_port,
    http_method: row.http_method || 'GET',
    http_headers: httpHeaders,
    http_body: row.http_body,
    http_body_type: (row.http_body_type || 'none') as HttpBodyType,
    http_accepted_status_codes: row.http_accepted_status_codes || '200-299',
    http_follow_redirects: Boolean(row.http_follow_redirects),
    http_max_redirects: row.http_max_redirects,
    http_verify_tls: Boolean(row.http_verify_tls),
    auth_type: (row.auth_type || 'none') as AuthType,
    auth_config: maskedAuth,
    assertions,
    dns_record_type: (row.dns_record_type || null) as DnsRecordType | null,
    dns_expected_value: row.dns_expected_value,
    ssl_warn_days: row.ssl_warn_days,
    consecutive_failures: row.consecutive_failures,
    last_checked_at: row.last_checked_at,
    last_response_time_ms: row.last_response_time_ms,
    ssl_expires_at: row.ssl_expires_at,
    ssl_days_remaining: row.ssl_days_remaining,
    tags: tags ?? getMonitorTags(row.id),
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function buildMonitorUpdateFields(
  input: UpdateMonitorInput,
  targetProjectId: number,
  targetServiceId: number,
  authConfigEncrypted: string | null | undefined,
  now: string,
): { setClauses: string[]; values: unknown[] } {
  const setClauses: string[] = ['updated_at = ?']
  const values: unknown[] = [now]

  if (input.projectId !== undefined || input.project_id !== undefined) {
    setClauses.push('project_id = ?')
    values.push(targetProjectId)
  }
  if (input.serviceId !== undefined || input.service_id !== undefined) {
    setClauses.push('service_id = ?')
    values.push(targetServiceId)
  }
  if (input.name !== undefined) {
    setClauses.push('name = ?')
    values.push(input.name)
  }
  if (input.critical !== undefined) {
    setClauses.push('critical = ?')
    values.push(input.critical ? 1 : 0)
  }
  if (input.environment !== undefined) {
    setClauses.push('environment = ?')
    values.push(input.environment)
  }
  if (input.interval_seconds !== undefined) {
    setClauses.push('interval_seconds = ?')
    values.push(input.interval_seconds)
  }
  if (input.timeout_ms !== undefined) {
    setClauses.push('timeout_ms = ?')
    values.push(input.timeout_ms)
  }
  if (input.retry_attempts !== undefined) {
    setClauses.push('retry_attempts = ?')
    values.push(input.retry_attempts)
  }
  if (input.retry_interval_ms !== undefined) {
    setClauses.push('retry_interval_ms = ?')
    values.push(input.retry_interval_ms)
  }
  if (input.failure_threshold !== undefined) {
    setClauses.push('failure_threshold = ?')
    values.push(input.failure_threshold)
  }
  if (input.degraded_threshold_ms !== undefined) {
    setClauses.push('degraded_threshold_ms = ?')
    values.push(input.degraded_threshold_ms)
  }
  if (input.incident_on_degraded !== undefined) {
    setClauses.push('incident_on_degraded = ?')
    values.push(input.incident_on_degraded ? 1 : 0)
  }
  if (input.target_url !== undefined) {
    setClauses.push('target_url = ?')
    values.push(input.target_url)
  }
  if (input.target_host !== undefined) {
    setClauses.push('target_host = ?')
    values.push(input.target_host)
  }
  if (input.target_port !== undefined) {
    setClauses.push('target_port = ?')
    values.push(input.target_port)
  }
  if (input.http_method !== undefined) {
    setClauses.push('http_method = ?')
    values.push(input.http_method)
  }
  if (input.http_headers !== undefined) {
    setClauses.push('http_headers_json = ?')
    values.push(input.http_headers ? JSON.stringify(input.http_headers) : null)
  }
  if (input.http_body !== undefined) {
    setClauses.push('http_body = ?')
    values.push(input.http_body)
  }
  if (input.http_body_type !== undefined) {
    setClauses.push('http_body_type = ?')
    values.push(input.http_body_type)
  }
  if (input.http_accepted_status_codes !== undefined) {
    setClauses.push('http_accepted_status_codes = ?')
    values.push(input.http_accepted_status_codes)
  }
  if (input.http_follow_redirects !== undefined) {
    setClauses.push('http_follow_redirects = ?')
    values.push(input.http_follow_redirects ? 1 : 0)
  }
  if (input.http_max_redirects !== undefined) {
    setClauses.push('http_max_redirects = ?')
    values.push(input.http_max_redirects)
  }
  if (input.http_verify_tls !== undefined) {
    setClauses.push('http_verify_tls = ?')
    values.push(input.http_verify_tls ? 1 : 0)
  }
  if (input.assertions !== undefined) {
    setClauses.push('assertions_json = ?')
    values.push(input.assertions.length > 0 ? JSON.stringify(input.assertions) : null)
  }
  if (input.dns_record_type !== undefined) {
    setClauses.push('dns_record_type = ?')
    values.push(input.dns_record_type)
  }
  if (input.dns_expected_value !== undefined) {
    setClauses.push('dns_expected_value = ?')
    values.push(input.dns_expected_value)
  }
  if (input.ssl_warn_days !== undefined) {
    setClauses.push('ssl_warn_days = ?')
    values.push(input.ssl_warn_days)
  }

  if (input.auth_type !== undefined) {
    setClauses.push('auth_type = ?')
    values.push(input.auth_type)
  }
  if (authConfigEncrypted !== undefined) {
    setClauses.push('auth_config_encrypted = ?')
    values.push(authConfigEncrypted)
  }

  return { setClauses, values }
}
