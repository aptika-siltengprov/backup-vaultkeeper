import { describe, it, expect, vi, beforeEach } from 'vitest'
import { deleteUptimeMonitor } from './delete-uptime-monitor'

describe('deleteUptimeMonitor', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('deletes monitor successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ message: 'Monitor deleted' }),
    } as Response)

    const res = await deleteUptimeMonitor(1)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.message).toBe('Monitor deleted')
    }
  })

  it('returns failure on delete error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Failed to delete' }),
    } as Response)

    const res = await deleteUptimeMonitor(1)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Failed to delete')
    }
  })
})
