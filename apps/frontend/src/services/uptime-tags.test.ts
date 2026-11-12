import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeTags } from './uptime-tags'

describe('uptime-tags service', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetchUptimeTags sends GET /api/uptime/tags and returns tag array', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(['api', 'prod', 'db']),
    } as Response)

    const tags = await fetchUptimeTags()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/uptime/tags', expect.any(Object))
    expect(tags).toEqual(['api', 'prod', 'db'])
  })

  it('throws when request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
    } as Response)

    await expect(fetchUptimeTags()).rejects.toThrow('Failed to fetch uptime tags')
  })
})
