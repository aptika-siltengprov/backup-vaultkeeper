import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { addDaysUtc, subHours, subMinutes } from '../../../seed/types.js'
import {
  UPTIME_PROJECTS_FIXTURES,
  UPTIME_SERVICES_FIXTURES,
  UPTIME_MONITORS_FIXTURES,
} from './uptime-fixtures.js'
import {
  seedUptimeChecksAndMetrics,
  seedUptimeIncidentsAndEvents,
} from './uptime-history-fixtures.js'

export function seedUptimeDomain(
  now: Date = new Date(),
  nowIso: string = now.toISOString(),
  todayCal: string = nowIso.slice(0, 10),
): void {
  logger.info('Seeding uptime monitoring fleet, checks, and metrics...')
  const insertUpProj = db.prepare(`
    INSERT OR IGNORE INTO projects (name, key, description, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `)
  const getProjByKey = db.prepare('SELECT id FROM projects WHERE key = ?')

  const insertUpSvc = db.prepare(`
    INSERT INTO uptime_services (project_id, name, description, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  const insertUpTag = db.prepare('INSERT OR IGNORE INTO tags (name) VALUES (?)')
  const getTagByName = db.prepare('SELECT id FROM tags WHERE name = ?')
  const insertUpMonitorTag = db.prepare(
    'INSERT INTO uptime_monitor_tags (monitor_id, tag_id) VALUES (?, ?)',
  )

  const upTagNames = ['prod', 'critical', 'eu-west', 'api', 'public', 'internal']
  const upTagMap: Record<string, number> = {}
  for (const tn of upTagNames) {
    insertUpTag.run(tn)
    const row = getTagByName.get(tn) as { id: number }
    upTagMap[tn] = row.id
  }

  const projIds: number[] = []
  for (const p of UPTIME_PROJECTS_FIXTURES) {
    const key = p.slug
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8)
    insertUpProj.run(p.name, key, p.description, subHours(now, p.hoursAgo).toISOString(), nowIso)
    const row = getProjByKey.get(key) as { id: number }
    projIds.push(row.id)
  }

  const svcIds: number[] = []
  for (const s of UPTIME_SERVICES_FIXTURES) {
    svcIds.push(
      Number(
        insertUpSvc.run(
          projIds[s.projIndex],
          s.name,
          s.description,
          subHours(now, s.hoursAgo).toISOString(),
          nowIso,
        ).lastInsertRowid,
      ),
    )
  }

  const insertMonitor = db.prepare(`
    INSERT INTO uptime_monitors (
      project_id, service_id, name, type, state, critical, environment,
      interval_seconds, timeout_ms, retry_attempts, retry_interval_ms, failure_threshold,
      degraded_threshold_ms, incident_on_degraded, target_url, target_host, target_port,
      http_method, http_accepted_status_codes, http_follow_redirects, http_verify_tls,
      auth_type, consecutive_failures, last_checked_at, last_response_time_ms,
      ssl_expires_at, ssl_days_remaining, ssl_warn_days, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const monitorIds: number[] = []
  const insertQueue = db.prepare(`
    INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at)
    VALUES (?, 'pending', ?, ?)
  `)

  for (const m of UPTIME_MONITORS_FIXTURES) {
    const sslExp = m.sslDays ? addDaysUtc(todayCal, m.sslDays) + 'T00:00:00.000Z' : null
    const monId = Number(
      insertMonitor.run(
        projIds[m.projIdIndex],
        svcIds[m.svcIdIndex],
        m.name,
        m.type,
        m.state,
        m.critical,
        'production',
        60,
        10000,
        1,
        5000,
        2,
        m.degradedThresholdMs ?? null,
        0,
        m.targetUrl ?? null,
        m.targetHost ?? null,
        m.targetPort ?? null,
        'GET',
        '200-299',
        1,
        1,
        'none',
        m.consecutiveFailures,
        m.state === 'PAUSED' ? null : subMinutes(now, 1).toISOString(),
        m.state === 'PAUSED' ? null : m.lastRespMs,
        sslExp,
        m.sslDays ?? null,
        14,
        subHours(now, 24 * 30).toISOString(),
        nowIso,
      ).lastInsertRowid,
    )
    monitorIds.push(monId)

    for (const t of m.tags) {
      if (upTagMap[t]) {
        insertUpMonitorTag.run(monId, upTagMap[t])
      }
    }

    insertQueue.run(monId, nowIso, nowIso)
  }

  const insertResult = db.prepare(`
    INSERT INTO uptime_check_results (
      monitor_id, state, status_code, response_time_ms,
      dns_time_ms, tcp_time_ms, tls_time_ms, ttfb_ms, response_size_bytes,
      error_message, checked_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertHourly = db.prepare(`
    INSERT INTO uptime_hourly_metrics (
      monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
      uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  seedUptimeChecksAndMetrics(insertResult, insertHourly, monitorIds, UPTIME_MONITORS_FIXTURES, now)

  const insertIncident = db.prepare(`
    INSERT INTO uptime_incidents (
      monitor_id, title, severity, status, source, started_at, resolved_at, duration_seconds, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertEvent = db.prepare(`
    INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
    VALUES (?, ?, ?, ?)
  `)

  seedUptimeIncidentsAndEvents(insertIncident, insertEvent, monitorIds, now, nowIso)

  const insertHeartbeat = db.prepare(`
    INSERT INTO uptime_system_heartbeats (component, last_heartbeat_at, last_execution_at, metadata_json)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(component) DO UPDATE SET
      last_heartbeat_at = excluded.last_heartbeat_at,
      last_execution_at = excluded.last_execution_at,
      metadata_json = excluded.metadata_json
  `)

  insertHeartbeat.run(
    'scheduler',
    subMinutes(now, 0.2).toISOString(),
    subMinutes(now, 0.2).toISOString(),
    JSON.stringify({ active_monitors: monitorIds.length, queue_scheduled: monitorIds.length }),
  )

  insertHeartbeat.run(
    'worker',
    subMinutes(now, 0.1).toISOString(),
    subMinutes(now, 0.1).toISOString(),
    JSON.stringify({ concurrency: 5, checks_executed_last_minute: 8 }),
  )

  logger.info('Uptime domain seeded successfully.')
}

export const seedUptime = seedUptimeDomain
