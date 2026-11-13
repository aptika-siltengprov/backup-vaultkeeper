import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fetchUptimeProject } from './fetch-uptime-project'

describe('fetchUptimeProject', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches and maps single project with services successfully', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 42,
          name: 'Core Platform',
          slug: 'core-platform',
          description: 'Main APIs',
          created_at: '2026-11-12T00:00:00.000Z',
          updated_at: '2026-11-12T00:00:00.000Z',
          health_state: 'UP',
          services: [
            {
              id: 101,
              project_id: 42,
              name: 'Auth Service',
              slug: 'auth-service',
              description: 'Authentication',
              created_at: '2026-11-12T00:00:00.000Z',
              updated_at: '2026-11-12T00:00:00.000Z',
              health_state: 'UP',
            },
          ],
        }),
    } as Response)

    const project = await fetchUptimeProject(42)
    expect(project.id).toBe(42)
    expect(project.name).toBe('Core Platform')
    expect(project.healthState).toBe('UP')
    expect(project.services).toHaveLength(1)
    expect(project.services[0].id).toBe(101)
    expect(project.services[0].name).toBe('Auth Service')
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/uptime/projects/42', { signal: undefined })
  })

  it('throws on non-ok response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 404,
    } as Response)

    await expect(fetchUptimeProject(99)).rejects.toThrow('Failed to fetch uptime project')
  })
})
