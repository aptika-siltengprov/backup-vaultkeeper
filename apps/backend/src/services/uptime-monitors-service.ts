import { db } from '../db.js'
import { AppError } from '../utils/app-error.js'
import { encrypt, decrypt } from '../utils/encryption.js'
import { config } from '../config/index.js'
import { calculateAvailability, floorToHourIso } from './uptime-metrics-service.js'
import type {
  CreateMonitorInput,
  UpdateMonitorInput,
  BulkMonitorsInput,
  MonitorRecord,
  MonitorType,
  MonitorState,
  AuthConfig,
  Assertion,
  HttpBodyType,
  DnsRecordType,
  AuthType,
} from '../types/uptime-schemas.js'

export const SECRET_MASK = '••••••••'

interface RawMonitorRow {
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

export function isMaskedPlaceholder(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed === SECRET_MASK) return true
  return /^[•*]+$/.test(trimmed)
}

export function maskAuthConfig(authType: string, authConfig: AuthConfig | null): AuthConfig | null {
  if (!authConfig || authType === 'none') return null
  const masked: AuthConfig = { ...authConfig }

  if (authType === 'bearer') {
    if (masked.token) masked.token = SECRET_MASK
  } else if (authType === 'api_key') {
    if (masked.header_value) masked.header_value = SECRET_MASK
    if (masked.query_param_value) masked.query_param_value = SECRET_MASK
  } else if (authType === 'basic') {
    if (masked.password) masked.password = SECRET_MASK
  }
  return masked
}

export function encryptAuthConfig(
  authType: string,
  authConfig: AuthConfig | null | undefined,
): string | null {
  if (!authConfig || authType === 'none') return null
  return encrypt(JSON.stringify(authConfig), config.betterAuthSecret)
}

export function decryptAuthConfig(encrypted: string | null | undefined): AuthConfig | null {
  if (!encrypted) return null
  try {
    const json = decrypt(encrypted, config.betterAuthSecret)
    return JSON.parse(json) as AuthConfig
  } catch {
    return null
  }
}

export function mergeAuthConfig(
  existingConfig: AuthConfig | null,
  newConfig: AuthConfig | null | undefined,
  authType: string,
  existingAuthType?: string | null,
): AuthConfig | null {
  if (authType === 'none') return null
  // When switching authType, discard previous credentials to prevent leaks
  const baseConfig = existingAuthType && existingAuthType !== authType ? null : existingConfig
  if (!newConfig) return baseConfig || null

  const merged: AuthConfig = { ...(baseConfig || {}), ...newConfig }

  if (authType === 'bearer') {
    if (isMaskedPlaceholder(newConfig.token) || !newConfig.token) {
      merged.token = baseConfig?.token
    }
  } else if (authType === 'api_key') {
    if (isMaskedPlaceholder(newConfig.header_value) || !newConfig.header_value) {
      merged.header_value = baseConfig?.header_value
    }
    if (isMaskedPlaceholder(newConfig.query_param_value) || !newConfig.query_param_value) {
      merged.query_param_value = baseConfig?.query_param_value
    }
  } else if (authType === 'basic') {
    if (isMaskedPlaceholder(newConfig.password) || !newConfig.password) {
      merged.password = baseConfig?.password
    }
  }
  return merged
}

export function syncMonitorTags(monitorId: number, tags: string[]): void {
  db.prepare('DELETE FROM uptime_monitor_tags WHERE monitor_id = ?').run(monitorId)

  const insertTagStmt = db.prepare('INSERT OR IGNORE INTO uptime_tags (name) VALUES (?)')
  const getTagStmt = db.prepare('SELECT id FROM uptime_tags WHERE name = ?')
  const insertLinkStmt = db.prepare(
    'INSERT OR IGNORE INTO uptime_monitor_tags (monitor_id, tag_id) VALUES (?, ?)',
  )

  const uniqueTags = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)))

  for (const tag of uniqueTags) {
    insertTagStmt.run(tag)
    const row = getTagStmt.get(tag) as { id: number } | undefined
    if (row) {
      insertLinkStmt.run(monitorId, row.id)
    }
  }
}

export function getMonitorTags(monitorId: number): string[] {
  const rows = db
    .prepare(
      `SELECT t.name FROM uptime_tags t
       INNER JOIN uptime_monitor_tags mt ON t.id = mt.tag_id
       WHERE mt.monitor_id = ?
       ORDER BY t.name ASC`,
    )
    .all(monitorId) as Array<{ name: string }>
  return rows.map((r) => r.name)
}

export function listUptimeTags(): string[] {
  const rows = db.prepare('SELECT name FROM uptime_tags ORDER BY name ASC').all() as Array<{
    name: string
  }>
  return rows.map((r) => r.name)
}

function formatMonitorRow(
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

export function createMonitor(input: CreateMonitorInput): MonitorRecord {
  const projectId = input.projectId ?? input.project_id!
  const serviceId = input.serviceId ?? input.service_id!

  const project = db.prepare('SELECT id FROM uptime_projects WHERE id = ?').get(projectId)
  if (!project) {
    throw new AppError('Project not found', 404)
  }

  const service = db
    .prepare('SELECT id, project_id FROM uptime_services WHERE id = ?')
    .get(serviceId) as { id: number; project_id: number } | undefined
  if (!service) {
    throw new AppError('Service not found', 404)
  }

  if (service.project_id !== projectId) {
    throw new AppError('Service does not belong to the specified project', 400)
  }

  const now = new Date().toISOString()
  const authEncrypted =
    input.auth_type && input.auth_type !== 'none'
      ? encryptAuthConfig(input.auth_type, input.auth_config)
      : null

  const headersJson = input.http_headers ? JSON.stringify(input.http_headers) : null
  const assertionsJson =
    input.assertions && input.assertions.length > 0 ? JSON.stringify(input.assertions) : null

  const targetPort =
    input.type === 'ssl' && (input.target_port === undefined || input.target_port === null)
      ? 443
      : input.target_port || null

  const createTx = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, environment,
          interval_seconds, timeout_ms, retry_attempts, retry_interval_ms,
          failure_threshold, degraded_threshold_ms, incident_on_degraded,
          target_url, target_host, target_port, http_method, http_headers_json,
          http_body, http_body_type, http_accepted_status_codes,
          http_follow_redirects, http_max_redirects, http_verify_tls,
          auth_type, auth_config_encrypted, assertions_json,
          dns_record_type, dns_expected_value, ssl_warn_days,
          created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, 'UNKNOWN', ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?
        ) RETURNING id`,
      )
      .get(
        projectId,
        serviceId,
        input.name,
        input.type,
        input.critical !== false ? 1 : 0,
        input.environment || null,
        input.interval_seconds ?? 60,
        input.timeout_ms ?? 10000,
        input.retry_attempts ?? 1,
        input.retry_interval_ms ?? 5000,
        input.failure_threshold ?? 2,
        input.degraded_threshold_ms || null,
        input.incident_on_degraded ? 1 : 0,
        input.target_url || null,
        input.target_host || null,
        targetPort,
        input.http_method || 'GET',
        headersJson,
        input.http_body || null,
        input.http_body_type || 'none',
        input.http_accepted_status_codes || '200-299',
        input.http_follow_redirects !== false ? 1 : 0,
        input.http_max_redirects ?? 10,
        input.http_verify_tls !== false ? 1 : 0,
        input.auth_type || 'none',
        authEncrypted,
        assertionsJson,
        input.dns_record_type || 'A',
        input.dns_expected_value || null,
        input.ssl_warn_days ?? 14,
        now,
        now,
      ) as { id: number }

    if (input.tags && input.tags.length > 0) {
      syncMonitorTags(result.id, input.tags)
    }
    return result.id
  })

  const newId = createTx()
  return getMonitorById(newId)
}

export function getMonitorById(id: number): MonitorRecord {
  const row = db
    .prepare(
      `SELECT m.*, p.name AS project_name, s.name AS service_name
       FROM uptime_monitors m
       LEFT JOIN uptime_projects p ON m.project_id = p.id
       LEFT JOIN uptime_services s ON m.service_id = s.id
       WHERE m.id = ?`,
    )
    .get(id) as RawMonitorRow | undefined
  if (!row) {
    throw new AppError('Monitor not found', 404)
  }
  const twentyFourHoursAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const uptimePct = calculateAvailability({ monitorId: id, sinceIso: twentyFourHoursAgoIso })
  return formatMonitorRow(row, undefined, uptimePct)
}

export interface ListMonitorsFilter {
  search?: string
  state?: string
  projectId?: number
  serviceId?: number
  environment?: string
  tag?: string
  type?: string
}

export function listMonitors(filters: ListMonitorsFilter = {}): MonitorRecord[] {
  const whereClauses: string[] = []
  const params: unknown[] = []

  if (filters.search) {
    const term = `%${filters.search}%`
    whereClauses.push('(m.name LIKE ? OR m.target_url LIKE ? OR m.target_host LIKE ?)')
    params.push(term, term, term)
  }

  if (filters.state) {
    whereClauses.push('m.state = ?')
    params.push(filters.state)
  }

  if (filters.projectId) {
    whereClauses.push('m.project_id = ?')
    params.push(filters.projectId)
  }

  if (filters.serviceId) {
    whereClauses.push('m.service_id = ?')
    params.push(filters.serviceId)
  }

  if (filters.environment) {
    whereClauses.push('m.environment = ?')
    params.push(filters.environment)
  }

  if (filters.type) {
    whereClauses.push('m.type = ?')
    params.push(filters.type)
  }

  if (filters.tag) {
    whereClauses.push(`EXISTS (
      SELECT 1 FROM uptime_monitor_tags mt
      JOIN uptime_tags t ON mt.tag_id = t.id
      WHERE mt.monitor_id = m.id AND t.name = ?
    )`)
    params.push(filters.tag)
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''
  const rows = db
    .prepare(
      `SELECT m.*, p.name AS project_name, s.name AS service_name
       FROM uptime_monitors m
       LEFT JOIN uptime_projects p ON m.project_id = p.id
       LEFT JOIN uptime_services s ON m.service_id = s.id
       ${whereSql}
       ORDER BY m.id DESC`,
    )
    .all(...params) as RawMonitorRow[]

  if (rows.length === 0) {
    return []
  }

  const monitorIds = rows.map((r) => r.id)
  const placeholders = monitorIds.map(() => '?').join(', ')

  // Batch load tags
  const tagsByMonitorId = new Map<number, string[]>()
  const tagRows = db
    .prepare(
      `SELECT mt.monitor_id, t.name
       FROM uptime_tags t
       INNER JOIN uptime_monitor_tags mt ON t.id = mt.tag_id
       WHERE mt.monitor_id IN (${placeholders})
       ORDER BY t.name ASC`,
    )
    .all(...monitorIds) as Array<{ monitor_id: number; name: string }>

  for (const r of tagRows) {
    const list = tagsByMonitorId.get(r.monitor_id) || []
    list.push(r.name)
    tagsByMonitorId.set(r.monitor_id, list)
  }

  // Batch compute 24h uptime availability
  const uptimeByMonitorId = new Map<number, number>()
  const twentyFourHoursAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const flooredHourIso = floorToHourIso(twentyFourHoursAgoIso)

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
      .all(...missingHourlyIds, twentyFourHoursAgoIso) as Array<{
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

  return rows.map((row) =>
    formatMonitorRow(row, tagsByMonitorId.get(row.id) || [], uptimeByMonitorId.get(row.id) ?? null),
  )
}

export function updateMonitor(id: number, input: UpdateMonitorInput): MonitorRecord {
  const current = db.prepare('SELECT * FROM uptime_monitors WHERE id = ?').get(id) as
    RawMonitorRow | undefined
  if (!current) {
    throw new AppError('Monitor not found', 404)
  }

  if (input.type && input.type !== current.type) {
    throw new AppError('Monitor type cannot be changed', 400, true, {
      type: ['Monitor type cannot be changed'],
    })
  }

  const targetProjectId = input.projectId ?? input.project_id ?? current.project_id
  const targetServiceId = input.serviceId ?? input.service_id ?? current.service_id

  if (targetProjectId !== current.project_id) {
    const project = db.prepare('SELECT id FROM uptime_projects WHERE id = ?').get(targetProjectId)
    if (!project) throw new AppError('Project not found', 404)
  }

  if (targetServiceId !== current.service_id || targetProjectId !== current.project_id) {
    const service = db
      .prepare('SELECT id, project_id FROM uptime_services WHERE id = ?')
      .get(targetServiceId) as { id: number; project_id: number } | undefined
    if (!service) throw new AppError('Service not found', 404)
    if (service.project_id !== targetProjectId) {
      throw new AppError('Service does not belong to the specified project', 400)
    }
  }

  const now = new Date().toISOString()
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

  // Handle Auth Type & Auth Config updates
  const effectiveAuthType =
    input.auth_type !== undefined ? input.auth_type : current.auth_type || 'none'
  if (input.auth_type !== undefined) {
    setClauses.push('auth_type = ?')
    values.push(input.auth_type)
  }

  if (effectiveAuthType === 'none') {
    if (current.auth_type !== 'none' || input.auth_type === 'none') {
      setClauses.push('auth_config_encrypted = ?')
      values.push(null)
    }
  } else if (input.auth_config !== undefined || input.auth_type !== undefined) {
    const existingDecrypted = decryptAuthConfig(current.auth_config_encrypted)
    const merged = mergeAuthConfig(
      existingDecrypted,
      input.auth_config,
      effectiveAuthType,
      current.auth_type,
    )
    setClauses.push('auth_config_encrypted = ?')
    values.push(encryptAuthConfig(effectiveAuthType, merged))
  }

  const updateTx = db.transaction(() => {
    values.push(id)
    db.prepare(`UPDATE uptime_monitors SET ${setClauses.join(', ')} WHERE id = ?`).run(...values)

    if (input.tags !== undefined) {
      syncMonitorTags(id, input.tags)
    }
  })

  updateTx()
  return getMonitorById(id)
}

export function deleteMonitor(id: number): void {
  const current = db.prepare('SELECT id FROM uptime_monitors WHERE id = ?').get(id)
  if (!current) {
    throw new AppError('Monitor not found', 404)
  }
  db.prepare('DELETE FROM uptime_monitors WHERE id = ?').run(id)
}

export function pauseMonitor(id: number): MonitorRecord {
  const current = db.prepare('SELECT id FROM uptime_monitors WHERE id = ?').get(id)
  if (!current) {
    throw new AppError('Monitor not found', 404)
  }

  const now = new Date().toISOString()
  db.transaction(() => {
    db.prepare('UPDATE uptime_monitors SET state = ?, updated_at = ? WHERE id = ?').run(
      'PAUSED',
      now,
      id,
    )
    db.prepare('DELETE FROM uptime_check_queue WHERE monitor_id = ?').run(id)
  })()

  return getMonitorById(id)
}

export function resumeMonitor(id: number): MonitorRecord {
  const current = db.prepare('SELECT id FROM uptime_monitors WHERE id = ?').get(id)
  if (!current) {
    throw new AppError('Monitor not found', 404)
  }

  const now = new Date().toISOString()
  db.transaction(() => {
    db.prepare('UPDATE uptime_monitors SET state = ?, updated_at = ? WHERE id = ?').run(
      'UNKNOWN',
      now,
      id,
    )
    db.prepare('DELETE FROM uptime_check_queue WHERE monitor_id = ?').run(id)
  })()

  return getMonitorById(id)
}

export function bulkMonitors(input: BulkMonitorsInput): { success: boolean; count: number } {
  if (input.monitorIds.length === 0) {
    return { success: true, count: 0 }
  }

  const placeholders = input.monitorIds.map(() => '?').join(', ')
  const rows = db
    .prepare(`SELECT id FROM uptime_monitors WHERE id IN (${placeholders})`)
    .all(...input.monitorIds) as Array<{ id: number }>

  const validIds = rows.map((r) => r.id)
  if (validIds.length === 0) {
    return { success: true, count: 0 }
  }

  const now = new Date().toISOString()
  const validPlaceholders = validIds.map(() => '?').join(', ')

  const runBulk = db.transaction(() => {
    if (input.action === 'pause') {
      db.prepare(
        `UPDATE uptime_monitors SET state = 'PAUSED', updated_at = ? WHERE id IN (${validPlaceholders})`,
      ).run(now, ...validIds)
      db.prepare(`DELETE FROM uptime_check_queue WHERE monitor_id IN (${validPlaceholders})`).run(
        ...validIds,
      )
    } else if (input.action === 'resume') {
      db.prepare(
        `UPDATE uptime_monitors SET state = 'UNKNOWN', updated_at = ? WHERE id IN (${validPlaceholders})`,
      ).run(now, ...validIds)
      db.prepare(`DELETE FROM uptime_check_queue WHERE monitor_id IN (${validPlaceholders})`).run(
        ...validIds,
      )
    } else if (input.action === 'delete') {
      db.prepare(`DELETE FROM uptime_monitors WHERE id IN (${validPlaceholders})`).run(...validIds)
    } else if (input.action === 'set_tags') {
      for (const monId of validIds) {
        syncMonitorTags(monId, input.tags || [])
      }
    }
  })

  runBulk()
  return { success: true, count: validIds.length }
}
