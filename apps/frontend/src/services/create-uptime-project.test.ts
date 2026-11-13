import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createUptimeProject } from './create-uptime-project'

describe('createUptimeProject', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('creates project successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 2,
          name: 'P2',
          slug: 'p2',
          description: 'Desc',
          created_at: 1000,
          updated_at: 2000,
          services: [],
        }),
    } as Response)

    const res = await createUptimeProject({ name: 'P2', slug: 'p2', description: 'Desc' })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.id).toBe(2)
      expect(res.data.name).toBe('P2')
    }
  })

  it('returns failure with field errors on 400', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      json: () =>
        Promise.resolve({
          error: 'Validation failed',
          fieldErrors: { name: ['Required'] },
        }),
    } as Response)

    const res = await createUptimeProject({ name: '', slug: 'p2' })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Validation failed')
      expect(res.fieldErrors?.name).toEqual(['Required'])
    }
  })

  it('handles network failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network error'))

    const res = await createUptimeProject({ name: 'P2', slug: 'p2' })
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.error).toBe('Network error')
    }
  })
})
