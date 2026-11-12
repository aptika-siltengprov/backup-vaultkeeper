import { beforeEach, expect, it, vi } from 'vitest'
import { deleteProject } from './delete-project'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends DELETE to /api/projects/:id and returns success', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({}),
  } as Response)

  const result = await deleteProject(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('DELETE')
  expect(result).toEqual({ success: true })
})

it('returns error message on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Project not found' }),
  } as Response)

  const result = await deleteProject(99)

  expect(result).toEqual({ success: false, error: 'Project not found' })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  const result = await deleteProject(1)

  expect(result).toEqual({ success: false, error: 'Request was cancelled' })
})
