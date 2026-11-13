import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeIncident } from './fetch-uptime-incident'

describe('fetchUptimeIncident', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches and maps single incident with timeline events', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 5,
          monitor_id: 10,
          monitor_name: 'Payment API',
          project_id: 2,
          project_name: 'Billing',
          service_id: 4,
          service_name: 'Stripe Gateway',
          title: 'High 500 error rate',
          severity: 'down',
          status: 'open',
          source: 'auto',
          started_at: '2026-11-12T10:00:00.000Z',
          resolved_at: null,
          duration_seconds: null,
          events: [
            {
              id: 1,
              incident_id: 5,
              event_type: 'detected',
              message: '2 consecutive check failures',
              created_at: '2026-11-12T10:00:00.000Z',
            },
          ],
        }),
    } as Response)

    const incident = await fetchUptimeIncident(5)
    expect(fetchSpy).toHaveBeenCalledWith('/api/uptime/incidents/5', { signal: undefined })
    expect(incident.id).toBe(5)
    expect(incident.monitorId).toBe(10)
    expect(incident.monitorName).toBe('Payment API')
    expect(incident.projectName).toBe('Billing')
    expect(incident.title).toBe('High 500 error rate')
    expect(incident.status).toBe('open')
    expect(incident.events).toHaveLength(1)
    expect(incident.events?.[0].eventType).toBe('detected')
  })

  it('throws an error when response is not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 404,
    } as Response)

    await expect(fetchUptimeIncident(999)).rejects.toThrow('Failed to fetch incident 999')
  })
})
