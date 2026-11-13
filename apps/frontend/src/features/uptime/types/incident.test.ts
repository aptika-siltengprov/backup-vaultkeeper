import { describe, it, expect } from 'vitest'
import { mapUptimeIncidentResponse } from './incident.js'

describe('incident type mapper', () => {
  it('maps incident record', () => {
    const rawIncident = {
      id: 50,
      monitor_id: 5,
      monitor_name: 'API Ping',
      cause: '503 Service Unavailable',
      status: 'resolved' as const,
      started_at: '2026-11-12T10:00:00.000Z',
      acknowledged_at: '2026-11-12T10:05:00.000Z',
      resolved_at: '2026-11-12T10:30:00.000Z',
      duration_seconds: 1800,
    }

    const mapped = mapUptimeIncidentResponse(rawIncident)
    expect(mapped.id).toBe(50)
    expect(mapped.monitorId).toBe(5)
    expect(mapped.status).toBe('resolved')
    expect(mapped.durationSeconds).toBe(1800)
  })

  it('maps incident with events, title, and project/service info', () => {
    const rawIncident = {
      id: 51,
      monitor_id: 5,
      monitor_name: 'API Ping',
      project_id: 1,
      project_name: 'Production',
      service_id: 2,
      service_name: 'Backend',
      title: 'Database connection failed',
      severity: 'down' as const,
      status: 'open' as const,
      source: 'auto' as const,
      started_at: '2026-11-12T10:00:00.000Z',
      resolved_at: null,
      duration_seconds: null,
      events: [
        {
          id: 1,
          incident_id: 51,
          event_type: 'detected' as const,
          message: 'Check failed 2 consecutive times',
          created_at: '2026-11-12T10:00:00.000Z',
        },
      ],
    }

    const mapped = mapUptimeIncidentResponse(rawIncident)
    expect(mapped.title).toBe('Database connection failed')
    expect(mapped.projectName).toBe('Production')
    expect(mapped.serviceName).toBe('Backend')
    expect(mapped.events).toHaveLength(1)
    expect(mapped.events?.[0].eventType).toBe('detected')
  })
})
