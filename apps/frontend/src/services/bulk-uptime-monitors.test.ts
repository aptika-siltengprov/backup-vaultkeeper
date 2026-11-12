import { describe, it, expect, vi, beforeEach } from 'vitest'
import { bulkUptimeMonitors } from './bulk-uptime-monitors'

describe('bulkUptimeMonitors', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('performs bulk action successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ affected: 3 }),
    } as Response)

    const res = await bulkUptimeMonitors({
      monitorIds: [1, 2, 3],
      action: 'pause',
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.affected).toBe(3)
    }
  })

  it('returns failure on bulk error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Bulk action failed' }),
    } as Response)

    const res = await bulkUptimeMonitors({
      monitorIds: [1],
      action: 'delete',
    })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Bulk action failed')
    }
  })
})
