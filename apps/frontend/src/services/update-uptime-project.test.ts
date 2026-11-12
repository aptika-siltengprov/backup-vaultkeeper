import { describe, it, expect, vi, beforeEach } from 'vitest'
import { updateUptimeProject } from './update-uptime-project'

describe('updateUptimeProject', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('updates project successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          name: 'Updated',
          slug: 'updated',
          description: null,
          created_at: 1000,
          updated_at: 3000,
          services: [],
        }),
    } as Response)

    const res = await updateUptimeProject(1, { name: 'Updated', slug: 'updated' })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.name).toBe('Updated')
    }
  })

  it('returns failure when response not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ error: 'Project not found' }),
    } as Response)

    const res = await updateUptimeProject(999, { name: 'P', slug: 'p' })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Project not found')
    }
  })
})
