import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchUptimeProjects,
  createUptimeProject,
  updateUptimeProject,
  deleteUptimeProject,
  createUptimeService,
  updateUptimeService,
  deleteUptimeService,
} from './uptime-projects'

describe('uptime-projects service', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('fetchUptimeProjects sends GET /api/uptime/projects and returns mapped projects', async () => {
    const raw = [
      {
        id: 1,
        name: 'Project 1',
        slug: 'p1',
        description: null,
        created_at: 'now',
        updated_at: 'now',
        health_state: 'UP',
        services: [],
      },
    ]

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(raw),
    } as Response)

    const projects = await fetchUptimeProjects()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/uptime/projects', expect.any(Object))
    expect(projects[0].healthState).toBe('UP')
  })

  it('createUptimeProject sends POST /api/uptime/projects and handles success & validation errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          name: 'P1',
          slug: 'p1',
          description: null,
          created_at: 'now',
          updated_at: 'now',
          services: [],
        }),
    } as Response)

    const successRes = await createUptimeProject({ name: 'P1', slug: 'p1' })
    expect(successRes.success).toBe(true)
    if (successRes.success && successRes.data) {
      expect(successRes.data.id).toBe(1)
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: () =>
        Promise.resolve({
          error: 'Validation failed',
          fieldErrors: { slug: ['Slug taken'] },
        }),
    } as Response)

    const errRes = await createUptimeProject({ name: 'P1', slug: 'p1' })
    expect(errRes.success).toBe(false)
    if (!errRes.success) {
      expect(errRes.error).toBe('Validation failed')
      expect(errRes.fieldErrors?.slug).toEqual(['Slug taken'])
    }
  })

  it('updateUptimeProject sends PUT /api/uptime/projects/:id', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 1,
          name: 'P1 Updated',
          slug: 'p1',
          description: null,
          created_at: 'now',
          updated_at: 'now',
          services: [],
        }),
    } as Response)

    const res = await updateUptimeProject(1, { name: 'P1 Updated', slug: 'p1' })
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/projects/1',
      expect.objectContaining({ method: 'PUT' }),
    )
    expect(res.success).toBe(true)
  })

  it('deleteUptimeProject sends DELETE /api/uptime/projects/:id', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    } as Response)

    const res = await deleteUptimeProject(1)
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/uptime/projects/1',
      expect.objectContaining({ method: 'DELETE' }),
    )
    expect(res.success).toBe(true)
  })

  it('service CRUD handles create, update, delete', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 10,
          project_id: 1,
          name: 'Web',
          slug: 'web',
          description: null,
          created_at: 'now',
          updated_at: 'now',
        }),
    } as Response)

    const createRes = await createUptimeService(1, { name: 'Web', slug: 'web' })
    expect(createRes.success).toBe(true)
    if (createRes.success && createRes.data) {
      expect(createRes.data.projectId).toBe(1)
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          id: 10,
          project_id: 1,
          name: 'Web 2',
          slug: 'web',
          description: null,
          created_at: 'now',
          updated_at: 'now',
        }),
    } as Response)

    const updateRes = await updateUptimeService(10, { name: 'Web 2', slug: 'web' })
    expect(updateRes.success).toBe(true)

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    } as Response)

    const deleteRes = await deleteUptimeService(10)
    expect(deleteRes.success).toBe(true)
  })
})
