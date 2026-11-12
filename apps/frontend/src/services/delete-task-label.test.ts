import { beforeEach, expect, it, vi } from 'vitest'
import { deleteTaskLabel } from './delete-task-label'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('deleteTaskLabel sends DELETE /api/task-labels/:id and handles fallback error', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: true, status: 204 } as Response)
  expect(await deleteTaskLabel(2)).toEqual({ success: true })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/task-labels/2')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('DELETE')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 500,
    json: () => Promise.reject(new SyntaxError('bad json')),
  } as Response)
  expect(await deleteTaskLabel(2)).toEqual({
    success: false,
    error: 'Failed to delete label',
  })
})
