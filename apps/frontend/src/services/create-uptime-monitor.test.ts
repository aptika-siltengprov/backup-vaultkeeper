import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createUptimeMonitor } from './create-uptime-monitor'

describe('createUptimeMonitor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('creates monitor successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          project_id: 1,
          name: 'New Mon',
          type: 'http',
          target_host: 'example.com',
          state: 'UNKNOWN',
          interval_seconds: 60,
          timeout_seconds: 5,
          consecutive_failures: 0,
          is_paused: 0,
          is_critical: 0,
          tags: [],
          created_at: '2026-11-12T00:00:00Z',
          updated_at: '2026-11-12T00:00:00Z',
        }),
    } as Response)

    const res = await createUptimeMonitor({ name: 'New Mon', target: 'https://test.com' })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.id).toBe(1)
    }
  })

  it('returns field errors on 400', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () =>
        Promise.resolve({
          error: 'Validation failed',
          fieldErrors: { target: ['Invalid URL'] },
        }),
    } as Response)

    const res = await createUptimeMonitor({ target: 'invalid' })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.fieldErrors?.target).toEqual(['Invalid URL'])
    }
  })

  it('extracts server message from backend errorHandler format', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () =>
        Promise.resolve({
          status: 'error',
          message: 'Target host is unreachable',
        }),
    } as Response)

    const res = await createUptimeMonitor({ target: 'https://unreachable.local' })
    expect(res).toEqual({
      success: false,
      error: 'Target host is unreachable',
      fieldErrors: undefined,
    })
  })

  it('handles non-JSON error response gracefully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.reject(new SyntaxError('Unexpected token <')),
    } as Response)

    const res = await createUptimeMonitor({ target: 'https://test.com' })
    expect(res).toEqual({
      success: false,
      error: 'Failed to create monitor',
      fieldErrors: undefined,
    })
  })
})
