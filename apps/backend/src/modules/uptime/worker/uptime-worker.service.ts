import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { recordHourlyRollup } from '../metrics/uptime-metrics.store.js'
import { syncMonitorIncidentLifecycle } from '../incidents/uptime-incidents.store.js'
import { decryptAuthConfig } from '../monitors/uptime-monitors-auth.js'
import { executeCheckCycle, type ProbeTarget, type ProbeResult } from '../uptime-probes/index.js'
import type { MonitorState, Assertion, DnsRecordType } from '../schemas/index.js'
import {
  type ClaimedQueueItem,
  claimQueueBatch,
  recordWorkerHeartbeat,
} from './uptime-queue.store.js'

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
