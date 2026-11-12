import { describe, it, expect, vi, beforeEach } from 'vitest'
import { deleteUptimeService } from './delete-uptime-service'

describe('deleteUptimeService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('deletes service successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ message: 'Service deleted' }),
    } as Response)

    const res = await deleteUptimeService(10)
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.message).toBe('Service deleted')
    }
  })

  it('returns failure on delete error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Cannot delete service with active monitors' }),
    } as Response)

    const res = await deleteUptimeService(10)
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Cannot delete service with active monitors')
    }
  })
})
