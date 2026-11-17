import { describe, it, expect, beforeEach, vi } from 'vitest'
import { db } from '../../../db.js'
import { encrypt } from '../../../utils/encryption.js'
import { config } from '../../../config/index.js'
import { claimQueueBatch, type ClaimedQueueItem } from './uptime-queue.store.js'
import { executeWorkerCycle, buildProbeTarget } from './uptime-worker.service.js'
import * as probesModule from '../uptime-probes/index.js'

describe('uptime-worker-lease', () => {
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
    db.prepare('DELETE FROM project_tags').run()
    db.prepare('DELETE FROM tags').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM projects').run()

    const now = new Date('2026-11-12T12:00:00.000Z').toISOString()
    const proj = db
      .prepare(
        'INSERT INTO projects (name, key, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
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
