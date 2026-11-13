import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '../db.js'
import {
  createManualIncident,
  getIncidentById,
  listIncidents,
  addIncidentNote,
  resolveIncident,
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
})
