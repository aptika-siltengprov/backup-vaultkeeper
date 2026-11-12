import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateUptimeService } from './update-uptime-service'

describe('updateUptimeService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('updates service successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 10,
          project_id: 1,
          name: 'Updated Service',
          slug: 'updated-service',
          description: null,
          created_at: 1000,
          updated_at: 3000,
        }),
    } as Response)

    const res = await updateUptimeService(10, { name: 'Updated Service', slug: 'updated-service' })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.name).toBe('Updated Service')
    }
  })

  it('returns error on failed update', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Service not found' }),
    } as Response)

    const res = await updateUptimeService(999, { name: 'S', slug: 's' })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Service not found')
    }
  })
})
