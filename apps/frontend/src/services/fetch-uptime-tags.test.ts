import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeTags } from './fetch-uptime-tags'

describe('fetchUptimeTags', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches tags successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(['api', 'prod', 'frontend']),
    } as Response)

    const tags = await fetchUptimeTags()
    expect(tags).toEqual(['api', 'prod', 'frontend'])
  })

  it('throws on non-ok response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 500,
    } as Response)

    await expect(fetchUptimeTags()).rejects.toThrow('Failed to fetch uptime tags')
  })
})
