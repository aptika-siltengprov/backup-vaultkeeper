import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { recordHourlyRollup } from './uptime-metrics-service.js'
import { syncMonitorIncidentLifecycle } from './uptime-incidents-service.js'
import { decryptAuthConfig } from './uptime-monitors-service.js'
import { executeCheckCycle, type ProbeTarget, type ProbeResult } from './uptime-probes/index.js'
import type {
  MonitorState,
  MonitorType,
  Assertion,
  DnsRecordType,
} from '../types/uptime-schemas.js'

export interface ClaimedQueueItem {
  id: number
  monitor_id: number
  status: 'pending' | 'running'
  scheduled_at: string
  leased_until: string | null
  worker_id: string | null
  created_at: string
  name: string
  type: MonitorType
  state: MonitorState
  interval_seconds: number
  timeout_ms: number
  retry_attempts: number
  retry_interval_ms: number
  failure_threshold: number
  degraded_threshold_ms: number | null
  incident_on_degraded: boolean
  target_url: string | null
  target_host: string | null
  target_port: number | null
  http_method: string
  http_headers_json: string | null
  http_body: string | null
  http_body_type: 'none' | 'json' | 'raw'
  http_accepted_status_codes: string
  http_follow_redirects: boolean
  http_max_redirects: number
  http_verify_tls: boolean
  auth_type: 'none' | 'bearer' | 'api_key' | 'basic'
  auth_config_encrypted: string | null
  assertions_json: string | null
  dns_record_type: string | null
  dns_expected_value: string | null
  ssl_warn_days: number | null
  consecutive_failures: number
}

interface QueueJoinRow {
  id: number
  monitor_id: number
  status: 'pending' | 'running'
  scheduled_at: string
  leased_until: string | null
  worker_id: string | null
  created_at: string
  name: string
  type: MonitorType
  state: MonitorState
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
  http_method: string
  http_headers_json: string | null
  http_body: string | null
  http_body_type: 'none' | 'json' | 'raw'
  http_accepted_status_codes: string
  http_follow_redirects: number
  http_max_redirects: number
  http_verify_tls: number
  auth_type: 'none' | 'bearer' | 'api_key' | 'basic'
  auth_config_encrypted: string | null
  assertions_json: string | null
  dns_record_type: string | null
  dns_expected_value: string | null
  ssl_warn_days: number | null
  consecutive_failures: number
}

/**
 * Atomically claims up to `limit` pending queue items for a worker.
 */
export function claimQueueBatch(
  workerId: string,
  limit = 10,
  now: Date = new Date(),
): ClaimedQueueItem[] {
  const leaseUntilIso = new Date(now.getTime() + 60_000).toISOString()

  let claimed: ClaimedQueueItem[] = []

  db.transaction(() => {
    const rawRows = db
      .prepare(
        `
        SELECT q.id, q.monitor_id, q.status, q.scheduled_at, q.leased_until, q.worker_id, q.created_at,
               m.name, m.type, m.state, m.interval_seconds, m.timeout_ms, m.retry_attempts,
               m.retry_interval_ms, m.failure_threshold, m.degraded_threshold_ms,
               m.incident_on_degraded, m.target_url, m.target_host, m.target_port,
               m.http_method, m.http_headers_json, m.http_body, m.http_body_type,
               m.http_accepted_status_codes, m.http_follow_redirects, m.http_max_redirects,
               m.http_verify_tls, m.auth_type, m.auth_config_encrypted, m.assertions_json,
               m.dns_record_type, m.dns_expected_value, m.ssl_warn_days, m.consecutive_failures
        FROM uptime_check_queue q
        JOIN uptime_monitors m ON q.monitor_id = m.id
        WHERE q.status = 'pending'
        ORDER BY q.scheduled_at ASC
        LIMIT ?
      `,
      )
      .all(limit) as QueueJoinRow[]

    if (rawRows.length === 0) {
      return
    }

    const ids = rawRows.map((r) => r.id)
    const placeholders = ids.map(() => '?').join(',')

    db.prepare(
      `
      UPDATE uptime_check_queue
      SET status = 'running', leased_until = ?, worker_id = ?
      WHERE id IN (${placeholders})
    `,
    ).run(leaseUntilIso, workerId, ...ids)

    claimed = rawRows.map((r): ClaimedQueueItem => ({
      ...r,
      incident_on_degraded: Boolean(r.incident_on_degraded),
      http_follow_redirects: Boolean(r.http_follow_redirects),
      http_verify_tls: Boolean(r.http_verify_tls),
      status: 'running',
      leased_until: leaseUntilIso,
      worker_id: workerId,
    }))
  })()

  return claimed
}

function parseHeaders(jsonStr: string | null): Record<string, string> | null {
  if (!jsonStr) return null
  try {
    const parsed = JSON.parse(jsonStr) as unknown
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>
    }
    return null
  } catch {
    return null
  }
}

function parseAssertions(jsonStr: string | null): Assertion[] {
  if (!jsonStr) return []
  try {
    const parsed = JSON.parse(jsonStr) as unknown
    if (Array.isArray(parsed)) {
      return parsed as Assertion[]
    }
    return []
  } catch {
    return []
  }
}

export function buildProbeTarget(item: ClaimedQueueItem): ProbeTarget {
  if (item.type === 'http') {
    return {
      type: 'http',
      target_url: item.target_url ?? '',
      http_method: item.http_method as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'HEAD' | 'DELETE',
      http_headers: parseHeaders(item.http_headers_json),
      http_body_type: item.http_body_type,
      http_body: item.http_body,
      http_accepted_status_codes: item.http_accepted_status_codes,
      http_follow_redirects: item.http_follow_redirects,
      http_max_redirects: item.http_max_redirects,
      http_verify_tls: item.http_verify_tls,
      auth_type: item.auth_type,
      auth_config: decryptAuthConfig(item.auth_config_encrypted),
      assertions: parseAssertions(item.assertions_json),
      timeout_ms: item.timeout_ms,
      retry_attempts: item.retry_attempts,
      retry_interval_ms: item.retry_interval_ms,
    }
  }

  if (item.type === 'tcp') {
    return {
      type: 'tcp',
      target_host: item.target_host ?? '',
      target_port: item.target_port ?? 0,
      timeout_ms: item.timeout_ms,
      retry_attempts: item.retry_attempts,
      retry_interval_ms: item.retry_interval_ms,
    }
  }

  if (item.type === 'dns') {
    return {
      type: 'dns',
      target_host: item.target_host ?? '',
      dns_record_type: (item.dns_record_type as DnsRecordType | null) ?? 'A',
      dns_expected_value: item.dns_expected_value,
      timeout_ms: item.timeout_ms,
      retry_attempts: item.retry_attempts,
      retry_interval_ms: item.retry_interval_ms,
    }
  }

  return {
    type: 'ssl',
    target_host: item.target_host ?? '',
    target_port: item.target_port ?? undefined,
    timeout_ms: item.timeout_ms,
    retry_attempts: item.retry_attempts,
    retry_interval_ms: item.retry_interval_ms,
  }
}

/**
 * Executes a single claimed check cycle and commits results + state machine updates.
 */
export async function processQueueItem(
  item: ClaimedQueueItem,
  workerId: string,
  now: Date = new Date(),
): Promise<ProbeResult> {
  const probeTarget = buildProbeTarget(item)

  // Execute probe asynchronously outside of any database transaction
  const probeResult = await executeCheckCycle(probeTarget)
  const nowIso = now.toISOString()

  // Commit results, rollups, state machine, and heartbeats in a synchronous transaction
  db.transaction(() => {
    // Determine check result state: 'UP', 'DEGRADED', or 'DOWN'
    let checkResultState: 'UP' | 'DEGRADED' | 'DOWN'
    const isDegraded =
      probeResult.state === 'UP' &&
      ((item.degraded_threshold_ms !== null &&
        probeResult.response_time_ms > item.degraded_threshold_ms) ||
        (item.type === 'ssl' &&
          probeResult.ssl_days_remaining !== undefined &&
          item.ssl_warn_days !== null &&
          probeResult.ssl_days_remaining <= item.ssl_warn_days))

    if (probeResult.state === 'DOWN') {
      checkResultState = 'DOWN'
    } else if (isDegraded) {
      checkResultState = 'DEGRADED'
    } else {
      checkResultState = 'UP'
    }

    // 1. Insert into uptime_check_results
    db.prepare(
      `
      INSERT INTO uptime_check_results (
        monitor_id, state, status_code, response_time_ms, dns_time_ms,
        tcp_time_ms, tls_time_ms, ttfb_ms, response_size_bytes,
        assertions_result_json, error_message, checked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
      item.monitor_id,
      checkResultState,
      probeResult.status_code ?? null,
      probeResult.response_time_ms,
      probeResult.dns_time_ms ?? null,
      probeResult.tcp_time_ms ?? null,
      probeResult.tls_time_ms ?? null,
      probeResult.ttfb_ms ?? null,
      probeResult.response_size_bytes ?? null,
      probeResult.assertions_result ? JSON.stringify(probeResult.assertions_result) : null,
      probeResult.error_message ?? null,
      nowIso,
    )

    // 2. Update hourly rollup metrics in uptime_hourly_metrics
    recordHourlyRollup({
      monitorId: item.monitor_id,
      nowIso,
    })

    // 3. State Machine & Incidents Evaluation
    const currentMonitor = db
      .prepare('SELECT state FROM uptime_monitors WHERE id = ?')
      .get(item.monitor_id) as { state: MonitorState } | undefined

    if (currentMonitor?.state === 'PAUSED') {
      // Monitor was paused while probe was in-flight.
      // Record check diagnostics without overwriting PAUSED state or altering incidents.
      db.prepare(
        `
        UPDATE uptime_monitors
        SET last_checked_at = ?,
            last_response_time_ms = ?,
            ssl_expires_at = COALESCE(?, ssl_expires_at),
            ssl_days_remaining = COALESCE(?, ssl_days_remaining),
            updated_at = ?
        WHERE id = ? AND state = 'PAUSED'
      `,
      ).run(
        nowIso,
        probeResult.response_time_ms,
        probeResult.ssl_expires_at ?? null,
        probeResult.ssl_days_remaining ?? null,
        nowIso,
        item.monitor_id,
      )
      db.prepare('DELETE FROM uptime_check_queue WHERE monitor_id = ?').run(item.monitor_id)
      recordWorkerHeartbeat(workerId, nowIso, item.monitor_id)
      return
    }

    let newConsecutiveFailures = item.consecutive_failures
    let newMonitorState: MonitorState = item.state
    if (probeResult.state === 'DOWN') {
      newConsecutiveFailures += 1
      if (newConsecutiveFailures >= item.failure_threshold) {
        newMonitorState = 'DOWN'
      }
    } else {
      newConsecutiveFailures = 0
      if (isDegraded) {
        newMonitorState = 'DEGRADED'
      } else {
        newMonitorState = 'UP'
      }
    }

    syncMonitorIncidentLifecycle({
      monitorId: item.monitor_id,
      monitorName: item.name,
      monitorType: item.type,
      incidentOnDegraded: item.incident_on_degraded,
      sslWarnDays: item.ssl_warn_days,
      state: probeResult.state,
      isDegraded,
      reachedFailureThreshold: newConsecutiveFailures >= item.failure_threshold,
      consecutiveFailures: newConsecutiveFailures,
      responseTimeMs: probeResult.response_time_ms,
      errorMessage: probeResult.error_message,
      sslDaysRemaining: probeResult.ssl_days_remaining,
      now,
      nowIso,
    })

    // 4. Update monitor record
    db.prepare(
      `
      UPDATE uptime_monitors
      SET consecutive_failures = ?,
          state = ?,
          last_checked_at = ?,
          last_response_time_ms = ?,
          ssl_expires_at = COALESCE(?, ssl_expires_at),
          ssl_days_remaining = COALESCE(?, ssl_days_remaining),
          updated_at = ?
      WHERE id = ? AND state != 'PAUSED'
    `,
    ).run(
      newConsecutiveFailures,
      newMonitorState,
      nowIso,
      probeResult.response_time_ms,
      probeResult.ssl_expires_at ?? null,
      probeResult.ssl_days_remaining ?? null,
      nowIso,
      item.monitor_id,
    )

    // 5. Remove completed item from queue
    db.prepare('DELETE FROM uptime_check_queue WHERE monitor_id = ?').run(item.monitor_id)

    // 6. Update worker heartbeat
    recordWorkerHeartbeat(workerId, nowIso, item.monitor_id)
  })()

  return probeResult
}

export function recordWorkerHeartbeat(workerId: string, nowIso: string, monitorId?: number): void {
  if (monitorId !== undefined) {
    db.prepare(
      `
      INSERT INTO uptime_system_heartbeats (component, last_heartbeat_at, last_execution_at, metadata_json)
      VALUES ('worker', ?, ?, ?)
      ON CONFLICT(component) DO UPDATE SET
        last_heartbeat_at = excluded.last_heartbeat_at,
        last_execution_at = excluded.last_execution_at,
        metadata_json = excluded.metadata_json
    `,
    ).run(nowIso, nowIso, JSON.stringify({ worker_id: workerId, monitor_id: monitorId }))
  } else {
    db.prepare(
      `
      INSERT INTO uptime_system_heartbeats (component, last_heartbeat_at, metadata_json)
      VALUES ('worker', ?, ?)
      ON CONFLICT(component) DO UPDATE SET
        last_heartbeat_at = excluded.last_heartbeat_at,
        metadata_json = excluded.metadata_json
    `,
    ).run(nowIso, JSON.stringify({ worker_id: workerId, idle: true }))
  }
}

/**
 * Runs one worker execution cycle: claims pending batch and processes each.
 */
export async function executeWorkerCycle(
  workerId: string,
  limit = 10,
  now = new Date(),
): Promise<number> {
  const items = claimQueueBatch(workerId, limit, now)
  if (items.length === 0) {
    recordWorkerHeartbeat(workerId, now.toISOString())
    return 0
  }

  logger.debug('Worker %s processing batch of %d items', workerId, items.length)

  for (const item of items) {
    try {
      await processQueueItem(item, workerId)
    } catch (err) {
      logger.error('Worker failed processing monitor %d: %s', item.monitor_id, err)
    }
  }

  return items.length
}
