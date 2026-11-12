import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeProjects } from './fetch-uptime-projects'

describe('fetchUptimeProjects', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches and maps projects successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve([
          {
            id: 1,
            name: 'P1',
            slug: 'p1',
            description: null,
            created_at: 1000,
            updated_at: 2000,
            services: [],
          },
        ]),
    } as Response)

    const projects = await fetchUptimeProjects()
    expect(projects).toHaveLength(1)
    expect(projects[0].name).toBe('P1')
    expect(projects[0].createdAt).toBe(1000)
  })

  it('throws on error response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 500,
    } as Response)

    await expect(fetchUptimeProjects()).rejects.toThrow('Failed to fetch uptime projects')
  })
})
