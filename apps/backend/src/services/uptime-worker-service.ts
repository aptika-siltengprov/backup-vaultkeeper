import { db } from '../db.js'
import { logger } from '../utils/logger.js'
import { computeP95 } from './uptime-metrics-service.js'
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

function getHourBucket(date: Date): string {
  const d = new Date(date)
  d.setUTCMinutes(0, 0, 0)
  return d.toISOString()
}

function getNextHourBucket(date: Date): string {
  const d = new Date(date)
  d.setUTCMinutes(0, 0, 0)
  d.setUTCHours(d.getUTCHours() + 1)
  return d.toISOString()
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
      auth_config_encrypted: item.auth_config_encrypted,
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

function openAutoIncident(
  monitorId: number,
  title: string,
  severity: 'down' | 'degraded',
  detectedMessage: string,
  openedMessage: string,
  nowIso: string,
): number {
  const insertInc = db.prepare(`
    INSERT INTO uptime_incidents (
      monitor_id, title, severity, status, source, started_at, created_at, updated_at
    ) VALUES (?, ?, ?, 'open', 'auto', ?, ?, ?) RETURNING id
  `)
  const incRow = insertInc.get(monitorId, title, severity, nowIso, nowIso, nowIso) as { id: number }

  db.prepare(
    `
    INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
    VALUES (?, 'detected', ?, ?), (?, 'opened', ?, ?)
  `,
  ).run(incRow.id, detectedMessage, nowIso, incRow.id, openedMessage, nowIso)

  return incRow.id
}

function resolveAutoIncident(
  incidentId: number,
  startedAt: string,
  recoveredMessage: string,
  now: Date,
  nowIso: string,
): void {
  const durationSeconds = Math.max(
    0,
    Math.floor((now.getTime() - new Date(startedAt).getTime()) / 1000),
  )
  db.prepare(
    `
    UPDATE uptime_incidents
    SET status = 'resolved', resolved_at = ?, duration_seconds = ?, updated_at = ?
    WHERE id = ?
  `,
  ).run(nowIso, durationSeconds, nowIso, incidentId)

  db.prepare(
    `
    INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
    VALUES (?, 'recovered', ?, ?), (?, 'resolved', ?, ?)
  `,
  ).run(incidentId, recoveredMessage, nowIso, incidentId, 'Incident automatically resolved', nowIso)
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
    const hourBucket = getHourBucket(now)
    const nextHourBucket = getNextHourBucket(now)

    const samples = db
      .prepare(
        `
        SELECT state, response_time_ms
        FROM uptime_check_results
        WHERE monitor_id = ? AND checked_at >= ? AND checked_at < ?
      `,
      )
      .all(item.monitor_id, hourBucket, nextHourBucket) as {
      state: 'UP' | 'DEGRADED' | 'DOWN'
      response_time_ms: number
    }[]

    const totalChecks = samples.length
    const upChecks = samples.filter((s) => s.state === 'UP').length
    const degradedChecks = samples.filter((s) => s.state === 'DEGRADED').length
    const downChecks = samples.filter((s) => s.state === 'DOWN').length
    const uptimePct =
      totalChecks > 0 ? Math.round(((upChecks + degradedChecks) / totalChecks) * 10000) / 100 : 0

    const latencies = samples
      .map((s) => s.response_time_ms)
      .filter((v) => typeof v === 'number' && !isNaN(v))
    let minResponse: number | null = null
    let maxResponse: number | null = null
    let avgResponse: number | null = null
    let p95Response: number | null = null

    if (latencies.length > 0) {
      minResponse = Math.min(...latencies)
      maxResponse = Math.max(...latencies)
      avgResponse =
        Math.round((latencies.reduce((sum, val) => sum + val, 0) / latencies.length) * 100) / 100

      p95Response = computeP95(latencies)
    }

    db.prepare(
      `
      INSERT INTO uptime_hourly_metrics (
        monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
        uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(monitor_id, hour_bucket) DO UPDATE SET
        total_checks = excluded.total_checks,
        up_checks = excluded.up_checks,
        degraded_checks = excluded.degraded_checks,
        down_checks = excluded.down_checks,
        uptime_pct = excluded.uptime_pct,
        min_response_ms = excluded.min_response_ms,
        max_response_ms = excluded.max_response_ms,
        avg_response_ms = excluded.avg_response_ms,
        p95_response_ms = excluded.p95_response_ms
    `,
    ).run(
      item.monitor_id,
      hourBucket,
      totalChecks,
      upChecks,
      degradedChecks,
      downChecks,
      uptimePct,
      minResponse,
      maxResponse,
      avgResponse,
      p95Response,
    )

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

        // Check if any open incident exists
        const openIncident = db
          .prepare(
            `
            SELECT id, severity FROM uptime_incidents
            WHERE monitor_id = ? AND status = 'open'
          `,
          )
          .get(item.monitor_id) as { id: number; severity: string } | undefined

        const failureReason = probeResult.error_message || 'Check cycle failed'

        if (!openIncident) {
          openAutoIncident(
            item.monitor_id,
            `${item.name} is down`,
            'down',
            `Failure detected: ${failureReason}`,
            `Incident automatically opened: monitor reached ${newConsecutiveFailures} consecutive failure(s)`,
            nowIso,
          )
        } else if (openIncident.severity === 'degraded') {
          // Escalate open degraded incident to down
          db.prepare(
            `
            UPDATE uptime_incidents
            SET severity = 'down', title = ?, updated_at = ?
            WHERE id = ?
          `,
          ).run(`${item.name} is down`, nowIso, openIncident.id)

          db.prepare(
            `
            INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
            VALUES (?, 'detected', ?, ?)
          `,
          ).run(
            openIncident.id,
            `Failure detected: ${failureReason}. Escalated from degraded to down`,
            nowIso,
          )
        }
      }
    } else {
      // Successful probe check cycle
      newConsecutiveFailures = 0

      // If there was an open automatic incident with severity 'down', resolve it
      const openDownIncident = db
        .prepare(
          `
          SELECT id, started_at FROM uptime_incidents
          WHERE monitor_id = ? AND status = 'open' AND source = 'auto' AND severity = 'down'
        `,
        )
        .get(item.monitor_id) as { id: number; started_at: string } | undefined

      if (openDownIncident) {
        resolveAutoIncident(
          openDownIncident.id,
          openDownIncident.started_at,
          `Service recovered: check passed (${probeResult.response_time_ms}ms)`,
          now,
          nowIso,
        )
      }

      if (isDegraded) {
        newMonitorState = 'DEGRADED'

        if (item.incident_on_degraded) {
          const openDegradedIncident = db
            .prepare(
              `
              SELECT id FROM uptime_incidents
              WHERE monitor_id = ? AND status = 'open'
            `,
            )
            .get(item.monitor_id) as { id: number } | undefined

          if (!openDegradedIncident) {
            const isSslCertWarning =
              item.type === 'ssl' &&
              probeResult.ssl_days_remaining !== undefined &&
              item.ssl_warn_days !== null &&
              probeResult.ssl_days_remaining <= item.ssl_warn_days

            const detectedMessage = isSslCertWarning
              ? `Degraded state detected: SSL certificate expires in ${probeResult.ssl_days_remaining} day(s)`
              : `Degraded performance detected: response time ${probeResult.response_time_ms}ms`

            openAutoIncident(
              item.monitor_id,
              `${item.name} is degraded`,
              'degraded',
              detectedMessage,
              'Incident automatically opened: monitor entered DEGRADED state',
              nowIso,
            )
          }
        }
      } else {
        newMonitorState = 'UP'

        // Resolve any remaining open automatic incident (e.g. degraded incident)
        const openAutoIncident = db
          .prepare(
            `
            SELECT id, started_at FROM uptime_incidents
            WHERE monitor_id = ? AND status = 'open' AND source = 'auto'
          `,
          )
          .get(item.monitor_id) as { id: number; started_at: string } | undefined

        if (openAutoIncident) {
          resolveAutoIncident(
            openAutoIncident.id,
            openAutoIncident.started_at,
            'Service check passed',
            now,
            nowIso,
          )
        }
      }
    }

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
