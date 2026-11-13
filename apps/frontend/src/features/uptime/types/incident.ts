export type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved' | 'open'
export type IncidentSeverity = 'down' | 'degraded'
export type IncidentEventType = 'detected' | 'opened' | 'note' | 'recovered' | 'resolved'

export interface IncidentEvent {
  id: number
  incidentId: number
  eventType: IncidentEventType
  message: string
  createdAt: string
}

export interface Incident {
  id: number
  monitorId: number
  monitorName?: string
  projectId?: number
  projectName?: string
  serviceId?: number
  serviceName?: string
  title?: string
  cause: string
  severity?: IncidentSeverity
  status: IncidentStatus
  source?: 'auto' | 'manual'
  startedAt: string
  acknowledgedAt: string | null
  resolvedAt: string | null
  durationSeconds: number | null
  events?: IncidentEvent[]
}

export interface RawIncidentEvent {
  id: number
  incident_id: number
  event_type: IncidentEventType
  message: string
  created_at: string
}

export interface RawIncident {
  id: number
  monitor_id: number
  monitor_name?: string
  project_id?: number
  project_name?: string
  service_id?: number
  service_name?: string
  title?: string
  cause?: string
  severity?: IncidentSeverity
  status: IncidentStatus
  source?: 'auto' | 'manual'
  started_at: string
  acknowledged_at?: string | null
  resolved_at: string | null
  duration_seconds: number | null
  events?: RawIncidentEvent[]
}

export function mapUptimeIncidentResponse(raw: RawIncident): Incident {
  const res: Incident = {
    id: raw.id,
    monitorId: raw.monitor_id,
    cause: raw.cause ?? raw.title ?? '',
    status: raw.status,
    startedAt: raw.started_at,
    acknowledgedAt: raw.acknowledged_at ?? null,
    resolvedAt: raw.resolved_at ?? null,
    durationSeconds: raw.duration_seconds ?? null,
  }
  if (raw.monitor_name !== undefined) res.monitorName = raw.monitor_name
  if (raw.title !== undefined) res.title = raw.title
  if (raw.severity !== undefined) res.severity = raw.severity
  if (raw.source !== undefined) res.source = raw.source
  if (raw.project_id !== undefined) res.projectId = raw.project_id
  if (raw.project_name !== undefined) res.projectName = raw.project_name
  if (raw.service_id !== undefined) res.serviceId = raw.service_id
  if (raw.service_name !== undefined) res.serviceName = raw.service_name
  if (raw.events !== undefined) {
    res.events = raw.events.map((e) => ({
      id: e.id,
      incidentId: e.incident_id,
      eventType: e.event_type,
      message: e.message,
      createdAt: e.created_at,
    }))
  }
  return res
}
