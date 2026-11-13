import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { calculateAvailability } from '../metrics/uptime-metrics.store.js'
import type {
  CreateMonitorInput,
  UpdateMonitorInput,
  MonitorRecord,
} from '../schemas/monitors.schemas.js'
import { encryptAuthConfig, decryptAuthConfig, mergeAuthConfig } from './uptime-monitors-auth.js'
import { syncMonitorTags } from './uptime-tags.store.js'
import {
  formatMonitorRow,
  buildMonitorUpdateFields,
  type RawMonitorRow,
} from './uptime-monitors.domain.js'

export { bulkMonitors } from './uptime-monitors-bulk.store.js'
export { listMonitors, type ListMonitorsFilter } from './uptime-monitors-query.store.js'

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

  const effectiveAuthType =
    input.auth_type !== undefined ? input.auth_type : current.auth_type || 'none'
  let authConfigEncrypted: string | null | undefined = undefined

  if (effectiveAuthType === 'none') {
    if (current.auth_type !== 'none' || input.auth_type === 'none') {
      authConfigEncrypted = null
    }
  } else if (input.auth_config !== undefined || input.auth_type !== undefined) {
    const existingDecrypted = decryptAuthConfig(current.auth_config_encrypted)
    const merged = mergeAuthConfig(
      existingDecrypted,
      input.auth_config,
      effectiveAuthType,
      current.auth_type,
    )
    authConfigEncrypted = encryptAuthConfig(effectiveAuthType, merged)
  }

  const now = new Date().toISOString()
  const { setClauses, values } = buildMonitorUpdateFields(
    input,
    targetProjectId,
    targetServiceId,
    authConfigEncrypted,
    now,
  )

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
