import { beforeEach, expect, it, vi } from 'vitest'
import { fetchProject } from './fetch-project'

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
