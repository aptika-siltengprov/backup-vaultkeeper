import { beforeEach, expect, it, vi } from 'vitest'
import { fetchProject, fetchProjects } from './fetch-projects'

const mockProject = {
  id: 1,
  name: 'Task Manager',
  key: 'TM',
  emoji: '📦',
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('fetchProjects sends GET to /api/projects by default', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve([mockProject]),
  } as Response)

  const result = await fetchProjects()

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects')
  expect(result).toEqual([mockProject])
})

it('fetchProjects appends ?includeArchived=true when requested', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve([mockProject]),
  } as Response)

  await fetchProjects(true)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects?includeArchived=true')
})

it('fetchProjects throws on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
    json: () => Promise.resolve({ message: 'Server error' }),
  } as Response)

  await expect(fetchProjects()).rejects.toThrow('Failed to fetch projects')
})

it('fetchProject sends GET to /api/projects/:id', async () => {
  const details = { ...mockProject, overviewMarkdown: '# Overview' }
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(details),
  } as Response)

  const result = await fetchProject(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1')
  expect(result).toEqual(details)
})

it('fetchProject throws on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Not found' }),
  } as Response)

  await expect(fetchProject(99)).rejects.toThrow('Failed to fetch project')
})
