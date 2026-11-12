import { beforeEach, expect, it, vi } from 'vitest'
import { updateProject } from './update-project'

const mockProject = {
  id: 1,
  name: 'Renamed',
  key: 'TM',
  emoji: '🚀',
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends PATCH to /api/projects/:id and returns updated project', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockProject),
  } as Response)

  const result = await updateProject(1, { name: 'Renamed', emoji: '🚀' })

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('PATCH')
  expect(result).toEqual({ success: true, data: mockProject })
})

it('returns error and fieldErrors on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 400,
    json: () => Promise.resolve({ message: 'Invalid name', fieldErrors: { name: ['Too short'] } }),
  } as Response)

  const result = await updateProject(1, { name: '' })

  expect(result).toEqual({
    success: false,
    error: 'Invalid name',
    fieldErrors: { name: ['Too short'] },
  })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  const result = await updateProject(1, { name: 'Renamed' })

  expect(result).toEqual({ success: false, error: 'Request was cancelled' })
})
