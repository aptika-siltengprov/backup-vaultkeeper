import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createUptimeService } from './create-uptime-service'

describe('createUptimeService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('creates service successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 10,
          project_id: 1,
          name: 'API Service',
          slug: 'api-service',
          description: null,
          created_at: 1000,
          updated_at: 2000,
        }),
    } as Response)

    const res = await createUptimeService(1, { name: 'API Service', slug: 'api-service' })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.id).toBe(10)
      expect(res.data.projectId).toBe(1)
      expect(res.data.name).toBe('API Service')
    }
  })

  it('returns failure when creation fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Service slug already exists' }),
    } as Response)

    const res = await createUptimeService(1, { name: 'API', slug: 'api' })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Service slug already exists')
    }
  })
})
