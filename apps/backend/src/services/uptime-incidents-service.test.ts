import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import {
  createManualIncident,
  getIncidentById,
  listIncidents,
  addIncidentNote,
  resolveIncident,
  syncMonitorIncidentLifecycle,
} from './uptime-incidents-service.js'

describe('uptime-incidents-service', () => {
  let projectId: number
  let serviceId: number
  let monitorId: number

  beforeEach(() => {
    db.prepare('DELETE FROM uptime_incident_events').run()
    db.prepare('DELETE FROM uptime_incidents').run()
    db.prepare('DELETE FROM uptime_monitors').run()
    db.prepare('DELETE FROM uptime_services').run()
    db.prepare('DELETE FROM uptime_projects').run()

    const nowIso = new Date('2026-11-12T10:00:00.000Z').toISOString()
    const proj = db
      .prepare(
        'INSERT INTO uptime_projects (name, slug, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get('Incident Project', 'incident-proj', null, nowIso, nowIso) as { id: number }
    projectId = proj.id

    const svc = db
      .prepare(
        'INSERT INTO uptime_services (project_id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?) RETURNING id',
      )
      .get(projectId, 'Incident Service', null, nowIso, nowIso) as { id: number }
    serviceId = svc.id

    const mon = db
      .prepare(
        `INSERT INTO uptime_monitors (
          project_id, service_id, name, type, state, critical, target_url, created_at, updated_at
        ) VALUES (?, ?, ?, 'http', 'UP', 1, 'https://example.com', ?, ?) RETURNING id`,
      )
      .get(projectId, serviceId, 'Incident Monitor', nowIso, nowIso) as { id: number }
    monitorId = mon.id
  })

  it('creates a manual incident with opened event', () => {
    const inc = createManualIncident({
      monitor_id: monitorId,
      title: 'Database connection spike',
      severity: 'degraded',
      message: 'Noticed high latencies',
    })

    expect(inc.id).toBeDefined()
    expect(inc.monitor_id).toBe(monitorId)
    expect(inc.title).toBe('Database connection spike')
    expect(inc.severity).toBe('degraded')
    expect(inc.status).toBe('open')
    expect(inc.source).toBe('manual')
    expect(inc.events).toBeDefined()
    expect(inc.events).toHaveLength(1)
    expect(inc.events![0].event_type).toBe('opened')
    expect(inc.events![0].message).toBe('Noticed high latencies')
  })

  it('lists incidents and filters by status, monitorId, projectId', () => {
    const inc1 = createManualIncident({
      monitor_id: monitorId,
      title: 'Incident 1',
      severity: 'down',
    })

    const inc2 = createManualIncident({
      monitor_id: monitorId,
      title: 'Incident 2',
      severity: 'degraded',
    })

    resolveIncident(inc2.id, { message: 'Fixed' })

    const all = listIncidents()
    expect(all).toHaveLength(2)

    const openOnly = listIncidents({ status: 'open' })
    expect(openOnly).toHaveLength(1)
    expect(openOnly[0].id).toBe(inc1.id)

    const resolvedOnly = listIncidents({ status: 'resolved' })
    expect(resolvedOnly).toHaveLength(1)
    expect(resolvedOnly[0].id).toBe(inc2.id)

    const byMonitor = listIncidents({ monitorId })
    expect(byMonitor).toHaveLength(2)

    const byProject = listIncidents({ projectId })
    expect(byProject).toHaveLength(2)

    const limited = listIncidents({ limit: 1 })
    expect(limited).toHaveLength(1)

    const orderedResolved = listIncidents({ status: 'resolved', orderBy: 'resolved_at' })
    expect(orderedResolved).toHaveLength(1)
    expect(orderedResolved[0].id).toBe(inc2.id)
  })

  it('appends notes to an incident timeline', () => {
    const inc = createManualIncident({
      monitor_id: monitorId,
      title: 'Incident Note Test',
      severity: 'down',
    })

    const noteEvent = addIncidentNote(inc.id, { message: 'Investigating load balancer' })
    expect(noteEvent.event_type).toBe('note')
    expect(noteEvent.message).toBe('Investigating load balancer')

    const fetched = getIncidentById(inc.id)
    expect(fetched.events).toBeDefined()
    expect(fetched.events).toHaveLength(2)
    expect(fetched.events![1].message).toBe('Investigating load balancer')
  })

  it('resolves an incident and calculates duration', () => {
    const inc = createManualIncident({
      monitor_id: monitorId,
      title: 'Incident Resolve Test',
      severity: 'down',
    })

    const resolved = resolveIncident(inc.id, { message: 'Traffic rerouted' })
    expect(resolved.status).toBe('resolved')
    expect(resolved.resolved_at).not.toBeNull()
    expect(resolved.duration_seconds).toBeGreaterThanOrEqual(0)
    expect(resolved.events).toBeDefined()
    expect(resolved.events!.map((e) => e.event_type)).toContain('resolved')
  })

  describe('syncMonitorIncidentLifecycle', () => {
    it('automatically opens a down incident when failure threshold is reached', () => {
      const now = new Date('2026-11-12T12:00:00.000Z')
      syncMonitorIncidentLifecycle({
        monitorId,
        monitorName: 'Incident Monitor',
        monitorType: 'http',
        incidentOnDegraded: false,
        sslWarnDays: null,
        state: 'DOWN',
        isDegraded: false,
        reachedFailureThreshold: true,
        consecutiveFailures: 3,
        responseTimeMs: 0,
        errorMessage: 'Connection refused',
        now,
      })

      const incidents = listIncidents({ monitorId, status: 'open' })
      expect(incidents).toHaveLength(1)
      expect(incidents[0].source).toBe('auto')
      expect(incidents[0].severity).toBe('down')
      expect(incidents[0].title).toBe('Incident Monitor is down')

      const fullInc = getIncidentById(incidents[0].id)
      expect(fullInc.events).toHaveLength(2)
      expect(fullInc.events![0].event_type).toBe('detected')
      expect(fullInc.events![0].message).toContain('Connection refused')
      expect(fullInc.events![1].event_type).toBe('opened')
      expect(fullInc.events![1].message).toContain('reached 3 consecutive failure(s)')
    })

    it('does not open an incident if failure threshold is not reached', () => {
      syncMonitorIncidentLifecycle({
        monitorId,
        monitorName: 'Incident Monitor',
        monitorType: 'http',
        incidentOnDegraded: false,
        sslWarnDays: null,
        state: 'DOWN',
        isDegraded: false,
        reachedFailureThreshold: false,
        consecutiveFailures: 1,
        responseTimeMs: 0,
        errorMessage: 'Connection timeout',
      })

      const incidents = listIncidents({ monitorId, status: 'open' })
      expect(incidents).toHaveLength(0)
    })

    it('escalates an auto degraded incident to down on subsequent DOWN state', () => {
      const now1 = new Date('2026-11-12T12:00:00.000Z')
      // Open degraded incident
      syncMonitorIncidentLifecycle({
        monitorId,
        monitorName: 'Incident Monitor',
        monitorType: 'http',
        incidentOnDegraded: true,
        sslWarnDays: null,
        state: 'UP',
        isDegraded: true,
        reachedFailureThreshold: false,
        consecutiveFailures: 0,
        responseTimeMs: 5000,
        now: now1,
      })

      const initialInc = listIncidents({ monitorId, status: 'open' })
      expect(initialInc).toHaveLength(1)
      expect(initialInc[0].severity).toBe('degraded')

      const now2 = new Date('2026-11-12T12:05:00.000Z')
      // Probe goes DOWN reaching failure threshold
      syncMonitorIncidentLifecycle({
        monitorId,
        monitorName: 'Incident Monitor',
        monitorType: 'http',
        incidentOnDegraded: true,
        sslWarnDays: null,
        state: 'DOWN',
        isDegraded: false,
        reachedFailureThreshold: true,
        consecutiveFailures: 2,
        responseTimeMs: 0,
        errorMessage: 'HTTP 500 Internal Error',
        now: now2,
      })

      const escalatedInc = listIncidents({ monitorId, status: 'open' })
      expect(escalatedInc).toHaveLength(1)
      expect(escalatedInc[0].id).toBe(initialInc[0].id)
      expect(escalatedInc[0].severity).toBe('down')
      expect(escalatedInc[0].title).toBe('Incident Monitor is down')

      const fullEscalated = getIncidentById(escalatedInc[0].id)
      const events = fullEscalated.events!
      expect(events).toHaveLength(3) // detected, opened, detected (escalated)
      expect(events[2].event_type).toBe('detected')
      expect(events[2].message).toContain('Escalated from degraded to down')
    })

    it('isolates manual incidents: does not auto-escalate or hijack manual degraded incidents', () => {
      // Operator creates a manual degraded incident
      const manualInc = createManualIncident({
        monitor_id: monitorId,
        title: 'Manual degraded incident',
        severity: 'degraded',
        message: 'Operator noticed degraded database query latency',
      })
      expect(manualInc.source).toBe('manual')

      // Automated check reports DOWN reaching threshold
      syncMonitorIncidentLifecycle({
        monitorId,
        monitorName: 'Incident Monitor',
        monitorType: 'http',
        incidentOnDegraded: false,
        sslWarnDays: null,
        state: 'DOWN',
        isDegraded: false,
        reachedFailureThreshold: true,
        consecutiveFailures: 2,
        responseTimeMs: 0,
        errorMessage: 'Service unavailable',
      })

      // The manual incident remains untouched
      const fetchedManual = getIncidentById(manualInc.id)
      expect(fetchedManual.severity).toBe('degraded')
      expect(fetchedManual.source).toBe('manual')
      expect(fetchedManual.title).toBe('Manual degraded incident')

      // A separate auto incident was opened for the down monitor
      const openIncidents = listIncidents({ monitorId, status: 'open' })
      expect(openIncidents).toHaveLength(2)

      const autoInc = openIncidents.find((i) => i.source === 'auto')
      expect(autoInc).toBeDefined()
      expect(autoInc!.severity).toBe('down')
    })

    it('auto-resolves open automatic incidents upon recovery and preserves manual incidents', () => {
      const now1 = new Date('2026-11-12T12:00:00.000Z')
      syncMonitorIncidentLifecycle({
        monitorId,
        monitorName: 'Incident Monitor',
        monitorType: 'http',
        incidentOnDegraded: false,
        sslWarnDays: null,
        state: 'DOWN',
        isDegraded: false,
        reachedFailureThreshold: true,
        consecutiveFailures: 2,
        responseTimeMs: 0,
        errorMessage: 'Check failed',
        now: now1,
      })

      const manualInc = createManualIncident(
        {
          monitor_id: monitorId,
          title: 'Manual maintenance incident',
          severity: 'down',
        },
        now1,
      )

      expect(listIncidents({ monitorId, status: 'open' })).toHaveLength(2)

      const now2 = new Date('2026-11-12T12:10:00.000Z')
      // Service recovers
      syncMonitorIncidentLifecycle({
        monitorId,
        monitorName: 'Incident Monitor',
        monitorType: 'http',
        incidentOnDegraded: false,
        sslWarnDays: null,
        state: 'UP',
        isDegraded: false,
        reachedFailureThreshold: false,
        consecutiveFailures: 0,
        responseTimeMs: 45,
        now: now2,
      })

      // Manual incident is STILL open
      const fetchedManual = getIncidentById(manualInc.id)
      expect(fetchedManual.status).toBe('open')

      // Auto incident is resolved with duration
      const resolvedList = listIncidents({ monitorId, status: 'resolved' })
      expect(resolvedList).toHaveLength(1)
      expect(resolvedList[0].source).toBe('auto')
      expect(resolvedList[0].duration_seconds).toBe(600) // 10 minutes

      const fullResolved = getIncidentById(resolvedList[0].id)
      expect(fullResolved.events!.map((e) => e.event_type)).toContain('recovered')
      expect(fullResolved.events!.map((e) => e.event_type)).toContain('resolved')
    })
  })
})
