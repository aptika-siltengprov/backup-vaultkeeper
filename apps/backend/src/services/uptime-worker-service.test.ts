import { describe, it, expect, beforeEach, vi } from 'vitest'
import { db } from '../db.js'
import { encrypt } from '../utils/encryption.js'
import { config } from '../config/index.js'
import {
  claimQueueBatch,
  processQueueItem,
  executeWorkerCycle,
  buildProbeTarget,
  type ClaimedQueueItem,
} from './uptime-worker-service.js'
import * as probesModule from './uptime-probes/index.js'

describe('uptime-worker-service', () => {
  let projectId: number
  let serviceId: number

  beforeEach(() => {
    vi.restoreAllMocks()

    // Clean tables in reverse FK order
    db.prepare('DELETE FROM uptime_check_queue').run()
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_system_heartbeats').run()
    db.prepare('DELETE FROM uptime_monitor_tags').run()
    db.prepare('DELETE FROM uptime_tags').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()

    const now = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get('Worker Proj', 'worker-proj', now, now) as { id: number }
    projectId = proj.id

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get(projectId, 'Worker Svc', now, now) as { id: number }
    serviceId = svc.id
  })

  function createMonitor(overrides: Record<string, unknown> = {}): number {
    const now = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const stmt = db.prepare(`
      INSERT INTO uptime_monitors (
        project_id, service_id, name, type, state, interval_seconds,
        failure_threshold, degraded_threshold_ms, incident_on_degraded,
        target_url, target_host, target_port, consecutive_failures,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
    `)
    const res = stmt.get(
      projectId,
      serviceId,
      overrides.name ?? 'Worker Monitor',
      overrides.type ?? 'http',
      overrides.state ?? 'UNKNOWN',
      overrides.interval_seconds ?? 60,
      overrides.failure_threshold ?? 2,
      overrides.degraded_threshold_ms ?? null,
      overrides.incident_on_degraded ?? 0,
      overrides.target_url ?? 'https://example.com',
      overrides.target_host ?? null,
      overrides.target_port ?? null,
      overrides.consecutive_failures ?? 0,
      overrides.created_at ?? now,
      overrides.updated_at ?? now,
    ) as { id: number }
    return res.id
  }

  function enqueueMonitor(monitorId: number, status = 'pending'): number {
    const now = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const res = db
      .prepare(
        `
        INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at)
        VALUES (?, ?, ?, ?) RETURNING id
      `,
      )
      .get(monitorId, status, now, now) as { id: number }
    return res.id
  }

  describe('claimQueueBatch', () => {
    it('claims pending items and sets status to running with leased_until and worker_id', () => {
      const mon1 = createMonitor({ name: 'Mon 1' })
      const mon2 = createMonitor({ name: 'Mon 2' })
      enqueueMonitor(mon1)
      enqueueMonitor(mon2)

      const now = new Date('2026-11-12T12:00:00.000Z')
      const items = claimQueueBatch('worker-test-1', 10, now)

      expect(items.length).toBe(2)
      expect(items[0].monitor_id).toBe(mon1)
      expect(items[1].monitor_id).toBe(mon2)

      const q1 = db
        .prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?')
        .get(mon1) as any
      expect(q1.status).toBe('running')
      expect(q1.worker_id).toBe('worker-test-1')
      expect(q1.leased_until).toBe(new Date('2026-11-12T12:01:00.000Z').toISOString())
    })

    it('does not claim items already in running state', () => {
      const mon1 = createMonitor({ name: 'Mon 1' })
      enqueueMonitor(mon1, 'running')

      const items = claimQueueBatch('worker-test-1', 10)
      expect(items.length).toBe(0)
    })
  })

  describe('processQueueItem — State Machine & Incidents', () => {
    it('increments consecutive_failures on probe failure without transitioning to DOWN if below threshold', async () => {
      const monId = createMonitor({
        name: 'Failure Below Threshold',
        state: 'UP',
        failure_threshold: 2,
        consecutive_failures: 0,
      })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'DOWN',
        response_time_ms: 50,
        error_message: 'Connection refused',
      })

      const now = new Date('2026-11-12T12:00:00.000Z')
      await processQueueItem(item, 'worker-1', now)

      const mon = db.prepare('SELECT * FROM uptime_monitors WHERE id = ?').get(monId) as any
      expect(mon.state).toBe('UP')
      expect(mon.consecutive_failures).toBe(1)

      // No incident opened yet
      const incidents = db.prepare('SELECT * FROM uptime_incidents WHERE monitor_id = ?').all(monId)
      expect(incidents.length).toBe(0)

      // Queue item removed
      const q = db.prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?').get(monId)
      expect(q).toBeUndefined()
    })

    it('transitions to DOWN and opens down incident when consecutive_failures reaches threshold', async () => {
      const monId = createMonitor({
        name: 'Failure Reaches Threshold',
        state: 'UP',
        failure_threshold: 2,
        consecutive_failures: 1, // already 1
      })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'DOWN',
        response_time_ms: 120,
        error_message: 'HTTP 500 Internal Server Error',
      })

      const now = new Date('2026-11-12T12:00:00.000Z')
      await processQueueItem(item, 'worker-1', now)

      const mon = db.prepare('SELECT * FROM uptime_monitors WHERE id = ?').get(monId) as any
      expect(mon.state).toBe('DOWN')
      expect(mon.consecutive_failures).toBe(2)

      // Incident created
      const incidents = db
        .prepare('SELECT * FROM uptime_incidents WHERE monitor_id = ?')
        .all(monId) as any[]
      expect(incidents.length).toBe(1)
      const inc = incidents[0]
      expect(inc.severity).toBe('down')
      expect(inc.status).toBe('open')
      expect(inc.source).toBe('auto')

      // Timeline events created
      const events = db
        .prepare('SELECT * FROM uptime_incident_events WHERE incident_id = ? ORDER BY id ASC')
        .all(inc.id) as any[]
      expect(events.length).toBe(2)
      expect(events[0].event_type).toBe('detected')
      expect(events[1].event_type).toBe('opened')
    })

    it('uses "Check cycle failed" fallback without forbidden terms when error_message is missing', async () => {
      const monId = createMonitor({
        name: 'Failure Fallback Msg',
        state: 'UP',
        failure_threshold: 1,
        consecutive_failures: 0,
      })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'DOWN',
        response_time_ms: 120,
      })

      const now = new Date('2026-11-12T12:00:00.000Z')
      await processQueueItem(item, 'worker-1', now)

      const inc = db
        .prepare('SELECT * FROM uptime_incidents WHERE monitor_id = ?')
        .get(monId) as any
      expect(inc).toBeDefined()

      const events = db
        .prepare('SELECT * FROM uptime_incident_events WHERE incident_id = ? ORDER BY id ASC')
        .all(inc.id) as any[]
      expect(events[0].message).toBe('Failure detected: Check cycle failed')
    })

    it('escalates existing open degraded incident to down when transitioning to DOWN', async () => {
      const monId = createMonitor({
        name: 'Escalate Degraded to Down',
        state: 'DEGRADED',
        failure_threshold: 1,
        consecutive_failures: 0,
      })

      // Pre-create an open degraded incident
      const now = new Date('2026-11-12T12:00:00.000Z')
      const incRes = db
        .prepare(
          `
          INSERT INTO uptime_incidents (
            monitor_id, title, severity, status, source, started_at, created_at, updated_at
          ) VALUES (?, ?, 'degraded', 'open', 'auto', ?, ?, ?) RETURNING id
        `,
        )
        .get(
          monId,
          'Escalate Degraded to Down is degraded',
          now.toISOString(),
          now.toISOString(),
          now.toISOString(),
        ) as { id: number }

      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'DOWN',
        response_time_ms: 50,
        error_message: 'Connection timed out',
      })

      await processQueueItem(item, 'worker-1', now)

      const inc = db.prepare('SELECT * FROM uptime_incidents WHERE id = ?').get(incRes.id) as any
      expect(inc.severity).toBe('down')
      expect(inc.title).toBe('Escalate Degraded to Down is down')

      const events = db
        .prepare('SELECT * FROM uptime_incident_events WHERE incident_id = ? ORDER BY id ASC')
        .all(incRes.id) as any[]
      expect(events.length).toBeGreaterThan(0)
      const lastEvent = events[events.length - 1]
      expect(lastEvent.event_type).toBe('detected')
      expect(lastEvent.message).toContain('Escalated from degraded to down')
    })

    it('transitions to DEGRADED and opens incident when latency exceeds degraded_threshold_ms and incident_on_degraded is true', async () => {
      const monId = createMonitor({
        name: 'Degraded Monitor',
        state: 'UP',
        degraded_threshold_ms: 500,
        incident_on_degraded: 1,
      })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 650, // exceeds 500
      })

      const now = new Date('2026-11-12T12:00:00.000Z')
      await processQueueItem(item, 'worker-1', now)

      const mon = db.prepare('SELECT * FROM uptime_monitors WHERE id = ?').get(monId) as any
      expect(mon.state).toBe('DEGRADED')
      expect(mon.consecutive_failures).toBe(0)

      const incidents = db
        .prepare('SELECT * FROM uptime_incidents WHERE monitor_id = ?')
        .all(monId) as any[]
      expect(incidents.length).toBe(1)
      expect(incidents[0].severity).toBe('degraded')
      expect(incidents[0].status).toBe('open')
    })

    it('transitions to DEGRADED without incident when incident_on_degraded is false', async () => {
      const monId = createMonitor({
        name: 'Degraded Monitor No Incident',
        state: 'UP',
        degraded_threshold_ms: 500,
        incident_on_degraded: 0,
      })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 600,
      })

      await processQueueItem(item, 'worker-1')

      const mon = db.prepare('SELECT * FROM uptime_monitors WHERE id = ?').get(monId) as any
      expect(mon.state).toBe('DEGRADED')

      const incidents = db.prepare('SELECT * FROM uptime_incidents WHERE monitor_id = ?').all(monId)
      expect(incidents.length).toBe(0)
    })

    it('transitions SSL monitor to DEGRADED when ssl_days_remaining <= ssl_warn_days', async () => {
      const monId = createMonitor({
        name: 'SSL Expiring',
        type: 'ssl',
        state: 'UP',
        target_host: 'example.com',
        ssl_warn_days: 14,
      })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 100,
        ssl_days_remaining: 10,
        ssl_expires_at: '2026-11-22T12:00:00.000Z',
      })

      await processQueueItem(item, 'worker-1')

      const mon = db.prepare('SELECT * FROM uptime_monitors WHERE id = ?').get(monId) as any
      expect(mon.state).toBe('DEGRADED')
      expect(mon.ssl_days_remaining).toBe(10)
    })

    it('transitions SSL monitor to DEGRADED and creates event with SSL expiration message', async () => {
      const monId = createMonitor({
        name: 'SSL Expiring Incident',
        type: 'ssl',
        state: 'UP',
        target_host: 'example.com',
        ssl_warn_days: 14,
        incident_on_degraded: 1,
      })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 100,
        ssl_days_remaining: 10,
        ssl_expires_at: '2026-11-22T12:00:00.000Z',
      })

      const now = new Date('2026-11-12T12:00:00.000Z')
      await processQueueItem(item, 'worker-1', now)

      const inc = db
        .prepare('SELECT * FROM uptime_incidents WHERE monitor_id = ?')
        .get(monId) as any
      expect(inc).toBeDefined()
      expect(inc.severity).toBe('degraded')

      const events = db
        .prepare('SELECT * FROM uptime_incident_events WHERE incident_id = ? ORDER BY id ASC')
        .all(inc.id) as any[]
      expect(events[0].message).toContain('SSL certificate expires in 10 day(s)')
    })

    it('recovers to UP and automatically resolves open automatic incident on normal pass', async () => {
      const monId = createMonitor({
        name: 'Recovering Monitor',
        state: 'DOWN',
        consecutive_failures: 3,
      })
      const startedAt = new Date('2026-11-12T11:50:00.000Z').toISOString()
      const incRes = db
        .prepare(
          `
          INSERT INTO uptime_incidents (monitor_id, title, severity, status, source, started_at, created_at, updated_at)
          VALUES (?, 'Down Incident', 'down', 'open', 'auto', ?, ?, ?) RETURNING id
        `,
        )
        .get(monId, startedAt, startedAt, startedAt) as { id: number }

      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 120,
      })

      const now = new Date('2026-11-12T12:00:00.000Z') // 10 minutes (600s) later
      await processQueueItem(item, 'worker-1', now)

      const mon = db.prepare('SELECT * FROM uptime_monitors WHERE id = ?').get(monId) as any
      expect(mon.state).toBe('UP')
      expect(mon.consecutive_failures).toBe(0)

      const incident = db
        .prepare('SELECT * FROM uptime_incidents WHERE id = ?')
        .get(incRes.id) as any
      expect(incident.status).toBe('resolved')
      expect(incident.resolved_at).toBe(now.toISOString())
      expect(incident.duration_seconds).toBe(600)

      const events = db
        .prepare('SELECT * FROM uptime_incident_events WHERE incident_id = ? ORDER BY id ASC')
        .all(incRes.id) as any[]
      expect(events.length).toBe(2)
      expect(events[0].event_type).toBe('recovered')
      expect(events[1].event_type).toBe('resolved')
    })
  })

  describe('Hourly Metrics Rollup & Heartbeat', () => {
    it('aggregates hourly rollups and records worker heartbeat', async () => {
      const monId = createMonitor({ name: 'Metrics Mon' })
      enqueueMonitor(monId)
      const [item] = claimQueueBatch('worker-1', 1)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 150,
      })

      const now = new Date('2026-11-12T12:30:00.000Z')
      await processQueueItem(item, 'worker-1', now)

      // Check results row
      const results = db
        .prepare('SELECT * FROM uptime_check_results WHERE monitor_id = ?')
        .all(monId) as any[]
      expect(results.length).toBe(1)
      expect(results[0].state).toBe('UP')
      expect(results[0].response_time_ms).toBe(150)

      // Hourly rollup
      const bucket = new Date('2026-11-12T12:00:00.000Z').toISOString()
      const metric = db
        .prepare('SELECT * FROM uptime_hourly_metrics WHERE monitor_id = ? AND hour_bucket = ?')
        .get(monId, bucket) as any
      expect(metric).toBeDefined()
      expect(metric.total_checks).toBe(1)
      expect(metric.up_checks).toBe(1)
      expect(metric.uptime_pct).toBe(100)
      expect(metric.avg_response_ms).toBe(150)
      expect(metric.p95_response_ms).toBe(150)

      // Worker heartbeat
      const hb = db
        .prepare('SELECT * FROM uptime_system_heartbeats WHERE component = ?')
        .get('worker') as any
      expect(hb).toBeDefined()
      expect(hb.last_heartbeat_at).toBe(now.toISOString())
    })

    it('preserves PAUSED state when monitor was paused while probe was in-flight', async () => {
      const monId = createMonitor({ name: 'Paused In Flight' })
      enqueueMonitor(monId)
      const item = claimQueueBatch('worker-1')[0]!

      // Simulate monitor being paused concurrently while check executes
      db.prepare("UPDATE uptime_monitors SET state = 'PAUSED' WHERE id = ?").run(monId)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValueOnce({
        state: 'UP',
        response_time_ms: 120,
      })

      const now = new Date('2026-11-12T13:00:00.000Z')
      await processQueueItem(item, 'worker-1', now)

      const updatedMon = db
        .prepare('SELECT state, last_response_time_ms FROM uptime_monitors WHERE id = ?')
        .get(monId) as { state: string; last_response_time_ms: number }

      expect(updatedMon.state).toBe('PAUSED')
      expect(updatedMon.last_response_time_ms).toBe(120)

      // Queue item is cleaned up
      const queueItem = db
        .prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?')
        .get(monId)
      expect(queueItem).toBeUndefined()

      // No incidents opened
      const incidents = db.prepare('SELECT * FROM uptime_incidents WHERE monitor_id = ?').all(monId)
      expect(incidents).toHaveLength(0)
    })
  })

  describe('executeWorkerCycle', () => {
    it('processes batch of claimed items', async () => {
      const mon1 = createMonitor({ name: 'Batch 1' })
      const mon2 = createMonitor({ name: 'Batch 2' })
      enqueueMonitor(mon1)
      enqueueMonitor(mon2)

      vi.spyOn(probesModule, 'executeCheckCycle').mockResolvedValue({
        state: 'UP',
        response_time_ms: 100,
      })

      const count = await executeWorkerCycle('worker-batch-test', 5)
      expect(count).toBe(2)

      const remaining = db.prepare('SELECT COUNT(*) as count FROM uptime_check_queue').get() as {
        count: number
      }
      expect(remaining.count).toBe(0)
    })

    it('records heartbeat even when queue is idle', async () => {
      const count = await executeWorkerCycle('worker-idle-test', 5)
      expect(count).toBe(0)

      const hb = db
        .prepare('SELECT * FROM uptime_system_heartbeats WHERE component = ?')
        .get('worker') as { component: string; last_heartbeat_at: string } | undefined
      expect(hb).toBeDefined()
      expect(hb?.last_heartbeat_at).toBeDefined()
    })
  })

  describe('buildProbeTarget', () => {
    it('decrypts encrypted auth_config_encrypted into auth_config for HTTP monitors', () => {
      const rawConfig = { token: 'secret-bearer-token' }
      const encrypted = encrypt(JSON.stringify(rawConfig), config.betterAuthSecret)

      const item: ClaimedQueueItem = {
        id: 1,
        monitor_id: 10,
        status: 'running',
        scheduled_at: '2026-11-12T12:00:00.000Z',
        leased_until: '2026-11-12T12:05:00.000Z',
        worker_id: 'test-worker',
        created_at: '2026-11-12T12:00:00.000Z',
        name: 'HTTP Auth Monitor',
        type: 'http',
        state: 'UNKNOWN',
        interval_seconds: 60,
        timeout_ms: 5000,
        retry_attempts: 1,
        retry_interval_ms: 1000,
        failure_threshold: 2,
        degraded_threshold_ms: null,
        incident_on_degraded: false,
        target_url: 'https://example.com/api',
        target_host: null,
        target_port: null,
        http_method: 'GET',
        http_headers_json: null,
        http_body: null,
        http_body_type: 'none',
        http_accepted_status_codes: '200',
        http_follow_redirects: false,
        http_max_redirects: 3,
        http_verify_tls: true,
        auth_type: 'bearer',
        auth_config_encrypted: encrypted,
        assertions_json: null,
        dns_record_type: null,
        dns_expected_value: null,
        ssl_warn_days: null,
        consecutive_failures: 0,
      }

      const target = buildProbeTarget(item)
      expect(target.type).toBe('http')
      if (target.type === 'http') {
        expect(target.auth_config).toEqual({ token: 'secret-bearer-token' })
      }
    })

    it('falls back to plaintext auth_config_encrypted if not encrypted', () => {
      const item: ClaimedQueueItem = {
        id: 2,
        monitor_id: 11,
        status: 'running',
        scheduled_at: '2026-11-12T12:00:00.000Z',
        leased_until: '2026-11-12T12:05:00.000Z',
        worker_id: 'test-worker',
        created_at: '2026-11-12T12:00:00.000Z',
        name: 'HTTP Plaintext Auth Monitor',
        type: 'http',
        state: 'UNKNOWN',
        interval_seconds: 60,
        timeout_ms: 5000,
        retry_attempts: 1,
        retry_interval_ms: 1000,
        failure_threshold: 2,
        degraded_threshold_ms: null,
        incident_on_degraded: false,
        target_url: 'https://example.com/api',
        target_host: null,
        target_port: null,
        http_method: 'GET',
        http_headers_json: null,
        http_body: null,
        http_body_type: 'none',
        http_accepted_status_codes: '200',
        http_follow_redirects: false,
        http_max_redirects: 3,
        http_verify_tls: true,
        auth_type: 'bearer',
        auth_config_encrypted: JSON.stringify({ token: 'plain-token' }),
        assertions_json: null,
        dns_record_type: null,
        dns_expected_value: null,
        ssl_warn_days: null,
        consecutive_failures: 0,
      }

      const target = buildProbeTarget(item)
      expect(target.type).toBe('http')
      if (target.type === 'http') {
        expect(target.auth_config).toEqual({ token: 'plain-token' })
      }
    })
  })
})
