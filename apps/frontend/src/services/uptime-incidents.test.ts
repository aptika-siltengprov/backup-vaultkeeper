import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchUptimeIncidents,
  createUptimeIncident,
  addUptimeIncidentNote,
  resolveUptimeIncident,
} from './uptime-incidents'

describe('uptime-incidents service', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetchUptimeIncidents sends GET /api/uptime/incidents with query params', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve([
          {
            id: 1,
            monitor_id: 10,
            cause: 'Down',
            status: 'investigating',
            started_at: 'now',
            acknowledged_at: null,
            resolved_at: null,
            duration_seconds: null,
          },
        ]),
    } as Response)

    const incidents = await fetchUptimeIncidents({ status: 'investigating' })
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/incidents?status=investigating',
      expect.any(Object),
    )
    expect(incidents[0].id).toBe(1)
  })

  it('createUptimeIncident sends POST /api/uptime/incidents', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          monitor_id: 10,
          cause: 'Down',
          status: 'investigating',
          started_at: 'now',
          acknowledged_at: null,
          resolved_at: null,
          duration_seconds: null,
        }),
    } as Response)

    const res = await createUptimeIncident({ monitorId: 10, cause: 'Down' })
    expect(res.success).toBe(true)
  })

  it('addUptimeIncidentNote and resolveUptimeIncident send POST', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    } as Response)

    const noteRes = await addUptimeIncidentNote(1, 'Investigating root cause')
    expect(noteRes.success).toBe(true)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/incidents/1/notes',
      expect.objectContaining({ method: 'POST' }),
    )

    const resolveRes = await resolveUptimeIncident(1)
    expect(resolveRes.success).toBe(true)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/incidents/1/resolve',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
