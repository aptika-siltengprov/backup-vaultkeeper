import { db } from '../../../db.js'
import { logger } from '../../../utils/logger.js'
import { addDaysUtc, floorToHourIso, subHours, subMinutes } from '../../../seed/types.js'

interface SeedMonitorDef {
  projId: number
  svcId: number
  name: string
  type: 'http' | 'tcp' | 'dns' | 'ssl'
  state: 'UP' | 'DEGRADED' | 'DOWN' | 'UNKNOWN' | 'PAUSED'
  critical: number
  targetUrl?: string
  targetHost?: string
  targetPort?: number
  lastRespMs: number
  consecutiveFailures: number
  degradedThresholdMs?: number
  sslDays?: number
  tags: string[]
}

export function seedUptimeDomain(
  now: Date = new Date(),
  nowIso: string = now.toISOString(),
  todayCal: string = nowIso.slice(0, 10),
): void {
  logger.info('Seeding uptime monitoring fleet, checks, and metrics...')
  const insertUpProj = db.prepare(`
    INSERT INTO uptime_projects (name, slug, description, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  const insertUpSvc = db.prepare(`
    INSERT INTO uptime_services (project_id, name, description, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  const insertUpTag = db.prepare('INSERT INTO uptime_tags (name) VALUES (?)')
  const insertUpMonitorTag = db.prepare(
    'INSERT INTO uptime_monitor_tags (monitor_id, tag_id) VALUES (?, ?)',
  )

  const upTagNames = ['prod', 'critical', 'eu-west', 'api', 'public', 'internal']
  const upTagMap: Record<string, number> = {}
  for (const tn of upTagNames) {
    upTagMap[tn] = Number(insertUpTag.run(tn).lastInsertRowid)
  }

  const upProjCoreId = Number(
    insertUpProj.run(
      'Core Infrastructure',
      'core-infra',
      'Mission critical internal systems, database clusters, and auth gateway',
      subHours(now, 24 * 40).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const upProjCustomer = Number(
    insertUpProj.run(
      'Customer Facing Systems',
      'customer-facing',
      'Public marketing website, customer API gateway, and docs portal',
      subHours(now, 24 * 35).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const upProjInternal = Number(
    insertUpProj.run(
      'Internal Developer Platforms',
      'internal-platforms',
      'CI build runners, observability telemetry, and artifact repository',
      subHours(now, 24 * 25).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  // Services
  const svcCliId = Number(
    insertUpSvc.run(
      upProjCoreId,
      'API Gateway & Auth',
      'Better Auth edge proxy and routing gateway',
      subHours(now, 24 * 40).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const svcDbId = Number(
    insertUpSvc.run(
      upProjCoreId,
      'PostgreSQL Cluster',
      'Primary database connection pool and replicas',
      subHours(now, 24 * 40).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const svcWebId = Number(
    insertUpSvc.run(
      upProjCustomer,
      'Public Website',
      'Marketing landing pages and documentation portal',
      subHours(now, 24 * 35).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const svcDashboardId = Number(
    insertUpSvc.run(
      upProjCustomer,
      'MeeAtWork Web Dashboard',
      'React SPA client web application',
      subHours(now, 24 * 35).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  const svcCId = Number(
    insertUpSvc.run(
      upProjInternal,
      'CI / CD Pipeline Service',
      'Continuous integration test runner queue',
      subHours(now, 24 * 25).toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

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

  const monitorsToSeed: SeedMonitorDef[] = [
    {
      projId: upProjCoreId,
      svcId: svcCliId,
      name: 'API Gateway /health endpoint',
      type: 'http',
      state: 'UP',
      critical: 1,
      targetUrl: 'https://api.meeatwork.com/health',
      lastRespMs: 42.5,
      consecutiveFailures: 0,
      degradedThresholdMs: 300,
      sslDays: 85,
      tags: ['prod', 'critical', 'api', 'eu-west'],
    },
    {
      projId: upProjCoreId,
      svcId: svcCliId,
      name: 'Auth Service Session Endpoint',
      type: 'http',
      state: 'DOWN',
      critical: 1,
      targetUrl: 'https://api.meeatwork.com/api/auth/get-session',
      lastRespMs: 0,
      consecutiveFailures: 4,
      degradedThresholdMs: 400,
      sslDays: 85,
      tags: ['prod', 'critical', 'api'],
    },
    {
      projId: upProjCoreId,
      svcId: svcDbId,
      name: 'PostgreSQL Primary TCP 5432',
      type: 'tcp',
      state: 'UP',
      critical: 1,
      targetHost: 'db.internal.meeatwork.com',
      targetPort: 5432,
      lastRespMs: 8.2,
      consecutiveFailures: 0,
      tags: ['prod', 'critical', 'internal'],
    },
    {
      projId: upProjCustomer,
      svcId: svcWebId,
      name: 'Public Landing Page (HTTPS)',
      type: 'http',
      state: 'DEGRADED',
      critical: 0,
      targetUrl: 'https://meeatwork.com',
      lastRespMs: 780.4,
      consecutiveFailures: 0,
      degradedThresholdMs: 500,
      sslDays: 9,
      tags: ['public', 'prod'],
    },
    {
      projId: upProjCustomer,
      svcId: svcDashboardId,
      name: 'Web Dashboard Client Bundle',
      type: 'http',
      state: 'UP',
      critical: 1,
      targetUrl: 'https://app.meeatwork.com/version',
      lastRespMs: 65.1,
      consecutiveFailures: 0,
      degradedThresholdMs: 400,
      sslDays: 92,
      tags: ['public', 'prod', 'eu-west'],
    },
    {
      projId: upProjInternal,
      svcId: svcCId,
      name: 'CI Runner DNS Resolution',
      type: 'dns',
      state: 'UP',
      critical: 0,
      targetHost: 'git.internal.meeatwork.com',
      lastRespMs: 12.0,
      consecutiveFailures: 0,
      tags: ['internal'],
    },
    {
      projId: upProjCustomer,
      svcId: svcWebId,
      name: 'Wildcard SSL Certificate Renewal',
      type: 'ssl',
      state: 'UP',
      critical: 1,
      targetHost: 'meeatwork.com',
      targetPort: 443,
      lastRespMs: 24.3,
      consecutiveFailures: 0,
      sslDays: 76,
      tags: ['public', 'critical'],
    },
    {
      projId: upProjInternal,
      svcId: svcCId,
      name: 'Ephemeral Previews Worker',
      type: 'http',
      state: 'PAUSED',
      critical: 0,
      targetUrl: 'https://preview.internal.meeatwork.com',
      lastRespMs: 0,
      consecutiveFailures: 0,
      tags: ['internal'],
    },
  ]

  const monitorIds: number[] = []
  const insertQueue = db.prepare(`
    INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at)
    VALUES (?, 'pending', ?, ?)
  `)

  for (const m of monitorsToSeed) {
    const sslExp = m.sslDays ? addDaysUtc(todayCal, m.sslDays) + 'T00:00:00.000Z' : null
    const monId = Number(
      insertMonitor.run(
        m.projId,
        m.svcId,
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

  for (let mIdx = 0; mIdx < monitorIds.length; mIdx++) {
    const monId = monitorIds[mIdx]
    const mDef = monitorsToSeed[mIdx]
    if (mDef.state === 'PAUSED') continue

    for (let c = 15; c >= 1; c--) {
      const checkTime = subMinutes(now, c * 2)
      const isDown = mDef.state === 'DOWN' && c <= 8
      const isDegraded = mDef.state === 'DEGRADED'

      const baseResp = isDown ? 0 : isDegraded ? 750 + Math.random() * 80 : 35 + Math.random() * 20
      const state = isDown ? 'DOWN' : isDegraded ? 'DEGRADED' : 'UP'
      const code = isDown ? 503 : 200
      const errMsg = isDown
        ? 'HTTP 503 Service Unavailable: upstream database connection pool exhausted'
        : null

      insertResult.run(
        monId,
        state,
        code,
        baseResp,
        isDown ? null : 4.5,
        isDown ? null : 8.2,
        isDown ? null : 12.1,
        isDown ? null : baseResp * 0.7,
        isDown ? 0 : 4096,
        errMsg,
        checkTime.toISOString(),
      )
    }
  }

  const insertHourly = db.prepare(`
    INSERT INTO uptime_hourly_metrics (
      monitor_id, hour_bucket, total_checks, up_checks, degraded_checks, down_checks,
      uptime_pct, min_response_ms, max_response_ms, avg_response_ms, p95_response_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  for (let mIdx = 0; mIdx < monitorIds.length; mIdx++) {
    const monId = monitorIds[mIdx]
    const mDef = monitorsToSeed[mIdx]
    if (mDef.state === 'PAUSED') continue

    for (let h = 23; h >= 0; h--) {
      const bucketIso = floorToHourIso(subHours(now, h).toISOString())
      const total = 60
      let down = 0
      let degraded = 0
      let up = total

      if (mDef.state === 'DOWN' && h <= 1) {
        down = h === 0 ? 55 : 30
        up = total - down
      } else if (mDef.state === 'DEGRADED' && h <= 6) {
        degraded = 40
        up = total - degraded
      }

      const uptimePct = Number((((up + degraded) / total) * 100).toFixed(2))
      const baseAvg = mDef.state === 'DEGRADED' ? 680.0 : 45.0 + (h % 5) * 4
      const minResp = baseAvg * 0.8
      const maxResp = baseAvg * 1.6
      const p95Resp = baseAvg * 1.3

      insertHourly.run(
        monId,
        bucketIso,
        total,
        up,
        degraded,
        down,
        uptimePct,
        minResp,
        maxResp,
        baseAvg,
        p95Resp,
      )
    }
  }

  const insertIncident = db.prepare(`
    INSERT INTO uptime_incidents (
      monitor_id, title, severity, status, source, started_at, resolved_at, duration_seconds, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  const insertEvent = db.prepare(`
    INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
    VALUES (?, ?, ?, ?)
  `)

  // Open Incident on Auth Monitor
  const authMonId = monitorIds[1]
  const openIncStarted = subMinutes(now, 45)
  const openIncId = Number(
    insertIncident.run(
      authMonId,
      'Auth Service Session Endpoint Failing (HTTP 503)',
      'down',
      'open',
      'auto',
      openIncStarted.toISOString(),
      null,
      null,
      openIncStarted.toISOString(),
      nowIso,
    ).lastInsertRowid,
  )

  insertEvent.run(
    openIncId,
    'detected',
    'Monitor detected consecutive HTTP 503 responses across 3 retry probes.',
    openIncStarted.toISOString(),
  )
  insertEvent.run(
    openIncId,
    'opened',
    'Incident automatically escalated to severity DOWN.',
    openIncStarted.toISOString(),
  )
  insertEvent.run(
    openIncId,
    'note',
    'Engineering investigating database connection pool exhaustion on replica cluster.',
    subMinutes(now, 20).toISOString(),
  )

  // Resolved Incident 1
  const apiMonId = monitorIds[0]
  const res1Started = subHours(now, 48)
  const res1Ended = subHours(now, 47.3)
  const res1Duration = Math.floor((res1Ended.getTime() - res1Started.getTime()) / 1000)

  const res1Id = Number(
    insertIncident.run(
      apiMonId,
      'High latency degradation on API Gateway /health',
      'degraded',
      'resolved',
      'auto',
      res1Started.toISOString(),
      res1Ended.toISOString(),
      res1Duration,
      res1Started.toISOString(),
      res1Ended.toISOString(),
    ).lastInsertRowid,
  )

  insertEvent.run(
    res1Id,
    'detected',
    'Response time exceeded degraded threshold (300ms) with p95 at 820ms.',
    res1Started.toISOString(),
  )
  insertEvent.run(
    res1Id,
    'opened',
    'Incident registered with severity DEGRADED.',
    res1Started.toISOString(),
  )
  insertEvent.run(
    res1Id,
    'recovered',
    'Traffic re-routed away from congested upstream edge node. Response time back under 40ms.',
    res1Ended.toISOString(),
  )
  insertEvent.run(
    res1Id,
    'resolved',
    'Incident resolved automatically after 10 consecutive healthy checks.',
    res1Ended.toISOString(),
  )

  // Resolved Incident 2
  const sslMonId = monitorIds[6]
  const res2Started = subHours(now, 120)
  const res2Ended = subHours(now, 119)
  const res2Duration = 3600

  const res2Id = Number(
    insertIncident.run(
      sslMonId,
      'Cert-Manager ACME challenge renew warning',
      'degraded',
      'resolved',
      'manual',
      res2Started.toISOString(),
      res2Ended.toISOString(),
      res2Duration,
      res2Started.toISOString(),
      res2Ended.toISOString(),
    ).lastInsertRowid,
  )

  insertEvent.run(
    res2Id,
    'opened',
    'Manual incident opened during DNS ACME renewal propagation delay.',
    res2Started.toISOString(),
  )
  insertEvent.run(
    res2Id,
    'resolved',
    'Cert-manager renewed Let’s Encrypt certificate successfully.',
    res2Ended.toISOString(),
  )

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
