import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchUptimeMonitors,
  fetchUptimeMonitor,
  createUptimeMonitor,
  updateUptimeMonitor,
  deleteUptimeMonitor,
  pauseUptimeMonitor,
  resumeUptimeMonitor,
  bulkUptimeMonitors,
} from './uptime-monitors'

describe('uptime-monitors service', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetchUptimeMonitors sends GET /api/uptime/monitors with query params', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve([
          {
            id: 1,
            service_id: 10,
            name: 'API',
            type: 'http',
            state: 'UP',
            interval_seconds: 60,
            timeout_seconds: 10,
            consecutive_failures: 0,
            is_paused: 0,
            is_critical: 1,
            target_host: 'api.example.com',
            target_port: null,
            http_method: 'GET',
            http_path: '/health',
            request_body: null,
            request_headers: null,
            auth_config: null,
            expected_status_code: 200,
            response_body_pattern: null,
            assertions: [],
            ssl_days_remaining: null,
            ssl_expires_at: null,
            last_check_at: null,
            next_check_at: null,
            created_at: 'now',
            updated_at: 'now',
            tags: ['api'],
          },
        ]),
    } as Response)

    const monitors = await fetchUptimeMonitors({ state: 'UP', search: 'api' })
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/monitors?search=api&state=UP',
      expect.any(Object),
    )
    expect(monitors[0].isPaused).toBe(false)
    expect(monitors[0].isCritical).toBe(true)
  })

  it('fetchUptimeMonitor fetches a single monitor by id', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          service_id: 10,
          name: 'API',
          type: 'http',
          state: 'UP',
          interval_seconds: 60,
          timeout_seconds: 10,
          consecutive_failures: 0,
          is_paused: 0,
          is_critical: 1,
          target_host: 'api.example.com',
          target_port: null,
          http_method: 'GET',
          http_path: '/health',
          request_body: null,
          request_headers: null,
          auth_config: null,
          expected_status_code: 200,
          response_body_pattern: null,
          assertions: [],
          ssl_days_remaining: null,
          ssl_expires_at: null,
          last_check_at: null,
          next_check_at: null,
          created_at: 'now',
          updated_at: 'now',
          tags: ['api'],
        }),
    } as Response)

    const monitor = await fetchUptimeMonitor(1)
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/uptime/monitors/1', expect.any(Object))
    expect(monitor.id).toBe(1)
  })

  it('create and update uptime monitor handle validation errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () =>
        Promise.resolve({ error: 'Host required', fieldErrors: { target_host: ['Required'] } }),
    } as Response)

    const res = await createUptimeMonitor({
      serviceId: 10,
      name: 'Test',
      type: 'http',
      targetHost: '',
    })

    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Host required')
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          service_id: 10,
          name: 'Updated Test',
          type: 'http',
          state: 'UP',
          interval_seconds: 60,
          timeout_seconds: 10,
          consecutive_failures: 0,
          is_paused: 0,
          is_critical: 0,
          target_host: 'example.com',
          target_port: null,
          http_method: 'GET',
          http_path: '/health',
          request_body: null,
          request_headers: null,
          auth_config: null,
          expected_status_code: 200,
          response_body_pattern: null,
          assertions: [],
          ssl_days_remaining: null,
          ssl_expires_at: null,
          last_check_at: null,
          next_check_at: null,
          created_at: 'now',
          updated_at: 'now',
        }),
    } as Response)

    const updateRes = await updateUptimeMonitor(1, { name: 'Updated Test' })
    expect(updateRes.success).toBe(true)
  })

  it('pause, resume, delete and bulk actions send correct requests', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    } as Response)

    const pauseRes = await pauseUptimeMonitor(1)
    expect(pauseRes.success).toBe(true)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/monitors/1/pause',
      expect.objectContaining({ method: 'POST' }),
    )

    const resumeRes = await resumeUptimeMonitor(1)
    expect(resumeRes.success).toBe(true)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/monitors/1/resume',
      expect.objectContaining({ method: 'POST' }),
    )

    const deleteRes = await deleteUptimeMonitor(1)
    expect(deleteRes.success).toBe(true)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/monitors/1',
      expect.objectContaining({ method: 'DELETE' }),
    )

    const bulkRes = await bulkUptimeMonitors({ monitorIds: [1, 2], action: 'pause' })
    expect(bulkRes.success).toBe(true)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/monitors/bulk',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
