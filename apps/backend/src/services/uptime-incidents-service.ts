import { db } from '../db.js'
import { AppError } from '../utils/app-error.js'
import type {
  CreateIncidentInput,
  AddIncidentNoteInput,
  ResolveIncidentInput,
  IncidentRecord,
  IncidentEventRecord,
} from '../types/uptime-schemas.js'

interface RawIncidentRow {
  id: number
  monitor_id: number
  title: string
  severity: 'down' | 'degraded'
  status: 'open' | 'resolved'
  source: 'auto' | 'manual'
  started_at: string
  resolved_at: string | null
  duration_seconds: number | null
  created_at: string
  updated_at: string
  monitor_name?: string
  project_id?: number
  project_name?: string
  service_id?: number
  service_name?: string
}

export interface ListIncidentsFilter {
  status?: string
  monitorId?: number
  projectId?: number
  orderBy?: 'created_at' | 'resolved_at'
  limit?: number
}

function getIncidentEvents(incidentId: number): IncidentEventRecord[] {
  return db
    .prepare(
      `
      SELECT id, incident_id, event_type, message, created_at
      FROM uptime_incident_events
      WHERE incident_id = ?
      ORDER BY created_at ASC, id ASC
    `,
    )
    .all(incidentId) as IncidentEventRecord[]
}

export function getIncidentById(incidentId: number): IncidentRecord {
  const row = db
    .prepare(
      `
      SELECT i.*, m.name AS monitor_name, m.project_id, p.name AS project_name, m.service_id, s.name AS service_name
      FROM uptime_incidents i
      JOIN uptime_monitors m ON i.monitor_id = m.id
      JOIN uptime_projects p ON m.project_id = p.id
      JOIN uptime_services s ON m.service_id = s.id
      WHERE i.id = ?
    `,
    )
    .get(incidentId) as RawIncidentRow | undefined

  if (!row) {
    throw new AppError('Incident not found', 404)
  }

  const events = getIncidentEvents(row.id)

  return {
    ...row,
    events,
  }
}

export function listIncidents(filter: ListIncidentsFilter = {}): IncidentRecord[] {
  const conditions: string[] = []
  const params: unknown[] = []

  if (filter.status) {
    conditions.push('i.status = ?')
    params.push(filter.status)
  }

  if (filter.monitorId !== undefined) {
    conditions.push('i.monitor_id = ?')
    params.push(filter.monitorId)
  }

  if (filter.projectId !== undefined) {
    conditions.push('m.project_id = ?')
    params.push(filter.projectId)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  const orderCol = filter.orderBy === 'resolved_at' ? 'i.resolved_at' : 'i.created_at'
  const limitClause = filter.limit && filter.limit > 0 ? `LIMIT ${Number(filter.limit)}` : ''

  const rows = db
    .prepare(
      `
      SELECT i.*, m.name AS monitor_name, m.project_id, p.name AS project_name, m.service_id, s.name AS service_name
      FROM uptime_incidents i
      JOIN uptime_monitors m ON i.monitor_id = m.id
      JOIN uptime_projects p ON m.project_id = p.id
      JOIN uptime_services s ON m.service_id = s.id
      ${whereClause}
      ORDER BY ${orderCol} DESC
      ${limitClause}
    `,
    )
    .all(...params) as RawIncidentRow[]

  return rows
}

export function createManualIncident(
  input: CreateIncidentInput,
  now: Date = new Date(),
): IncidentRecord {
  const monitor = db
    .prepare('SELECT id FROM uptime_monitors WHERE id = ?')
    .get(input.monitor_id) as { id: number } | undefined

  if (!monitor) {
    throw new AppError('Monitor not found', 404)
  }

  const nowIso = now.toISOString()
  let incidentId = 0

  db.transaction(() => {
    const insertInc = db.prepare(`
      INSERT INTO uptime_incidents (
        monitor_id, title, severity, status, source, started_at, created_at, updated_at
      ) VALUES (?, ?, ?, 'open', 'manual', ?, ?, ?) RETURNING id
    `)
    const row = insertInc.get(
      input.monitor_id,
      input.title,
      input.severity,
      nowIso,
      nowIso,
      nowIso,
    ) as { id: number }

    incidentId = row.id

    const openedMessage = input.message ?? `Incident manually opened: ${input.title}`
    db.prepare(
      `
      INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
      VALUES (?, 'opened', ?, ?)
    `,
    ).run(incidentId, openedMessage, nowIso)
  })()

  return getIncidentById(incidentId)
}

export function addIncidentNote(
  incidentId: number,
  input: AddIncidentNoteInput,
  now: Date = new Date(),
): IncidentEventRecord {
  const incident = db.prepare('SELECT id FROM uptime_incidents WHERE id = ?').get(incidentId) as
    { id: number } | undefined

  if (!incident) {
    throw new AppError('Incident not found', 404)
  }

  const nowIso = now.toISOString()
  let eventRecord: IncidentEventRecord | undefined

  db.transaction(() => {
    const res = db
      .prepare(
        `
        INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
        VALUES (?, 'note', ?, ?) RETURNING id, incident_id, event_type, message, created_at
      `,
      )
      .get(incidentId, input.message, nowIso) as IncidentEventRecord

    db.prepare('UPDATE uptime_incidents SET updated_at = ? WHERE id = ?').run(nowIso, incidentId)

    eventRecord = res
  })()

  return eventRecord!
}

export function resolveIncident(
  incidentId: number,
  input: ResolveIncidentInput = {},
  now: Date = new Date(),
): IncidentRecord {
  const incident = db
    .prepare('SELECT id, started_at, status FROM uptime_incidents WHERE id = ?')
    .get(incidentId) as { id: number; started_at: string; status: string } | undefined

  if (!incident) {
    throw new AppError('Incident not found', 404)
  }

  if (incident.status === 'resolved') {
    return getIncidentById(incidentId)
  }

  const nowIso = now.toISOString()
  const durationSeconds = Math.max(
    0,
    Math.floor((now.getTime() - new Date(incident.started_at).getTime()) / 1000),
  )

  db.transaction(() => {
    db.prepare(
      `
      UPDATE uptime_incidents
      SET status = 'resolved', resolved_at = ?, duration_seconds = ?, updated_at = ?
      WHERE id = ?
    `,
    ).run(nowIso, durationSeconds, nowIso, incidentId)

    const message = input.message ?? 'Incident manually resolved'
    db.prepare(
      `
      INSERT INTO uptime_incident_events (incident_id, event_type, message, created_at)
      VALUES (?, 'resolved', ?, ?)
    `,
    ).run(incidentId, message, nowIso)
  })()

  return getIncidentById(incidentId)
}
