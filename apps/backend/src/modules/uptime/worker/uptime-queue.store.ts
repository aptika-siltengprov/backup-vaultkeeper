import { db } from '../../../db.js'
import type { MonitorState, MonitorType } from '../schemas/index.js'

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
