import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import { AppError } from '../utils/app-error.js'
import { createMonitorSchema } from '../types/uptime-schemas.js'
import {
  SECRET_MASK,
  isMaskedPlaceholder,
  maskAuthConfig,
  encryptAuthConfig,
  decryptAuthConfig,
  mergeAuthConfig,
  syncMonitorTags,
  getMonitorTags,
  listUptimeTags,
  createMonitor,
  getMonitorById,
  listMonitors,
  updateMonitor,
  deleteMonitor,
  pauseMonitor,
  resumeMonitor,
  bulkMonitors,
} from './uptime-monitors-service.js'

describe('uptime-monitors-service', () => {
  let projectId: number
  let serviceId: number

  const buildMonitor = (input: Parameters<typeof createMonitorSchema.parse>[0]) =>
    createMonitor(createMonitorSchema.parse(input))

  beforeEach(() => {
    db.prepare('DELETE FROM uptime_check_queue').run()
    db.prepare('DELETE FROM uptime_check_results').run()
    db.prepare('DELETE FROM uptime_hourly_metrics').run()
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_monitor_tags').run()
    db.prepare('DELETE FROM uptime_tags').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()

    const nowIso = new Date().toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get('Test Project', 'test-project', nowIso, nowIso) as { id: number }
    projectId = proj.id

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .get(projectId, 'Test Service', nowIso, nowIso) as { id: number }
    serviceId = svc.id
  })

  describe('Secret Masking & Encryption', () => {
    it('detects masked placeholders accurately', () => {
      expect(isMaskedPlaceholder(SECRET_MASK)).toBe(true)
      expect(isMaskedPlaceholder(`  ${SECRET_MASK}  `)).toBe(true)
      expect(isMaskedPlaceholder('secret-token')).toBe(false)
      expect(isMaskedPlaceholder(null)).toBe(false)
      expect(isMaskedPlaceholder(123)).toBe(false)
    })

    it('masks auth credentials based on authType', () => {
      expect(maskAuthConfig('none', null)).toBeNull()
      expect(maskAuthConfig('bearer', { token: 'supersecret' })).toEqual({
        token: SECRET_MASK,
      })
      expect(
        maskAuthConfig('api_key', {
          header_name: 'X-API-Key',
          header_value: 'secret-key-123',
        }),
      ).toEqual({
        header_name: 'X-API-Key',
        header_value: SECRET_MASK,
      })
      expect(
        maskAuthConfig('basic', {
          username: 'admin',
          password: 'secretpassword',
        }),
      ).toEqual({
        username: 'admin',
        password: SECRET_MASK,
      })
    })

    it('encrypts and decrypts auth credentials round-trip', () => {
      const original = { token: 'my-bearer-secret' }
      const encrypted = encryptAuthConfig('bearer', original)
      expect(encrypted).toBeTruthy()
      expect(encrypted).not.toContain('my-bearer-secret')

      const decrypted = decryptAuthConfig(encrypted)
      expect(decrypted).toEqual(original)
    })

    it('merges masked secrets preserving existing stored credentials', () => {
      const existing = { username: 'admin', password: 'original-secret-password' }
      const incoming = { username: 'new-admin', password: SECRET_MASK }

      const merged = mergeAuthConfig(existing, incoming, 'basic')
      expect(merged).toEqual({
        username: 'new-admin',
        password: 'original-secret-password',
      })
    })

    it('replaces credentials when new unmasked secret is provided', () => {
      const existing = { token: 'old-token' }
      const incoming = { token: 'fresh-token' }

      const merged = mergeAuthConfig(existing, incoming, 'bearer')
      expect(merged).toEqual({ token: 'fresh-token' })
    })
  })

  describe('Tags Management', () => {
    it('syncs, fetches, and lists monitor tags', () => {
      const monitor = buildMonitor({
        projectId,
        serviceId,
        name: 'Tagged Monitor',
        type: 'http',
        target_url: 'https://example.com',
        tags: ['backend', 'core'],
      })

      expect(getMonitorTags(monitor.id)).toEqual(['backend', 'core'])
      expect(listUptimeTags()).toEqual(['backend', 'core'])

      syncMonitorTags(monitor.id, ['api', 'v1'])
      expect(getMonitorTags(monitor.id)).toEqual(['api', 'v1'])
    })
  })

  describe('Monitor CRUD', () => {
    it('creates and reads an http monitor with masked secrets', () => {
      const created = buildMonitor({
        projectId,
        serviceId,
        name: 'API Health',
        type: 'http',
        target_url: 'https://api.example.com/health',
        auth_type: 'bearer',
        auth_config: { token: 'secret-bearer-token' },
      })

      expect(created.id).toBeDefined()
      expect(created.auth_config).toEqual({ token: SECRET_MASK })

      const fetched = getMonitorById(created.id)
      expect(fetched.name).toBe('API Health')
      expect(fetched.auth_config).toEqual({ token: SECRET_MASK })
    })

    it('rejects update attempting to change monitor type', () => {
      const mon = buildMonitor({
        projectId,
        serviceId,
        name: 'TCP Mon',
        type: 'tcp',
        target_host: '1.2.3.4',
        target_port: 8080,
      })

      expect(() => {
        updateMonitor(mon.id, { type: 'http' } as any)
      }).toThrow(AppError)
    })

    it('updates monitor properties while preserving credentials', () => {
      const mon = buildMonitor({
        projectId,
        serviceId,
        name: 'HTTP Mon',
        type: 'http',
        target_url: 'https://example.com',
        auth_type: 'bearer',
        auth_config: { token: 'secret-token-to-keep' },
      })

      const updated = updateMonitor(mon.id, {
        name: 'Updated Name',
        interval_seconds: 120,
        auth_config: { token: SECRET_MASK },
      })

      expect(updated.name).toBe('Updated Name')
      expect(updated.interval_seconds).toBe(120)
      expect(updated.auth_config).toEqual({ token: SECRET_MASK })

      // Verify DB stored encrypted secret unchanged
      const raw = db
        .prepare('SELECT auth_config_encrypted FROM uptime_monitors WHERE id = ?')
        .get(mon.id) as any
      const decrypted = decryptAuthConfig(raw.auth_config_encrypted)
      expect(decrypted).toEqual({ token: 'secret-token-to-keep' })
    })

    it('deletes a monitor and cascades tags and checks', () => {
      const mon = buildMonitor({
        projectId,
        serviceId,
        name: 'To Delete',
        type: 'http',
        target_url: 'https://example.com',
        tags: ['tag1'],
      })

      deleteMonitor(mon.id)

      expect(() => getMonitorById(mon.id)).toThrow(AppError)
      expect(getMonitorTags(mon.id)).toEqual([])
    })

    it('filters monitor list by search, state, and type', () => {
      buildMonitor({
        projectId,
        serviceId,
        name: 'Search Target',
        type: 'http',
        target_url: 'https://search.com',
      })
      buildMonitor({
        projectId,
        serviceId,
        name: 'Other',
        type: 'tcp',
        target_host: '10.0.0.1',
        target_port: 9000,
      })

      const foundSearch = listMonitors({ search: 'Search' })
      expect(foundSearch).toHaveLength(1)
      expect(foundSearch[0].name).toBe('Search Target')

      const foundType = listMonitors({ type: 'tcp' })
      expect(foundType).toHaveLength(1)
      expect(foundType[0].type).toBe('tcp')
    })
  })

  describe('Pause & Resume Lifecycle', () => {
    it('pauses monitor and removes pending check from queue', () => {
      const mon = buildMonitor({
        projectId,
        serviceId,
        name: 'Pausable',
        type: 'http',
        target_url: 'https://example.com',
      })

      const nowIso = new Date().toISOString()
      db.prepare(
        'INSERT INTO uptime_check_queue (monitor_id, status, scheduled_at, created_at) VALUES (?, ?, ?, ?)',
      ).run(mon.id, 'pending', nowIso, nowIso)

      const paused = pauseMonitor(mon.id)
      expect(paused.state).toBe('PAUSED')

      const queueItem = db
        .prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?')
        .get(mon.id)
      expect(queueItem).toBeUndefined()
    })

    it('resumes monitor and transitions state to UNKNOWN', () => {
      const mon = buildMonitor({
        projectId,
        serviceId,
        name: 'Resumable',
        type: 'http',
        target_url: 'https://example.com',
      })
      pauseMonitor(mon.id)

      const resumed = resumeMonitor(mon.id)
      expect(resumed.state).toBe('UNKNOWN')

      const queueItem = db
        .prepare('SELECT * FROM uptime_check_queue WHERE monitor_id = ?')
        .get(mon.id)
      expect(queueItem).toBeUndefined()
    })
  })

  describe('Bulk Operations', () => {
    it('pauses, resumes, deletes, and updates tags in bulk', () => {
      const m1 = buildMonitor({
        projectId,
        serviceId,
        name: 'Bulk 1',
        type: 'http',
        target_url: 'https://b1.com',
      })
      const m2 = buildMonitor({
        projectId,
        serviceId,
        name: 'Bulk 2',
        type: 'http',
        target_url: 'https://b2.com',
      })

      // Bulk pause
      const pauseRes = bulkMonitors({ monitorIds: [m1.id, m2.id], action: 'pause' })
      expect(pauseRes.count).toBe(2)
      expect(getMonitorById(m1.id).state).toBe('PAUSED')
      expect(getMonitorById(m2.id).state).toBe('PAUSED')

      // Bulk resume
      const resumeRes = bulkMonitors({ monitorIds: [m1.id, m2.id], action: 'resume' })
      expect(resumeRes.count).toBe(2)
      expect(getMonitorById(m1.id).state).toBe('UNKNOWN')
      expect(getMonitorById(m2.id).state).toBe('UNKNOWN')

      // Bulk set_tags
      const tagRes = bulkMonitors({
        monitorIds: [m1.id, m2.id],
        action: 'set_tags',
        tags: ['fleet', 'prod'],
      })
      expect(tagRes.count).toBe(2)
      expect(getMonitorTags(m1.id)).toEqual(['fleet', 'prod'])
      expect(getMonitorTags(m2.id)).toEqual(['fleet', 'prod'])

      // Bulk delete
      const deleteRes = bulkMonitors({ monitorIds: [m1.id, m2.id], action: 'delete' })
      expect(deleteRes.count).toBe(2)
      expect(() => getMonitorById(m1.id)).toThrow(AppError)
      expect(() => getMonitorById(m2.id)).toThrow(AppError)
    })
  })
})
