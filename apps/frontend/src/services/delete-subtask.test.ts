import { beforeEach, expect, it, vi } from 'vitest'
import { deleteSubtask } from './delete-subtask'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('deleteSubtask sends DELETE to /api/subtasks/:subtaskId and handles errors', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: true, status: 204 } as Response)
  expect(await deleteSubtask(10)).toEqual({ success: true })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/subtasks/10')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('DELETE')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 404,
    json: () => Promise.reject(new SyntaxError('bad json')),
  } as Response)
  expect(await deleteSubtask(99)).toEqual({
    success: false,
    error: 'Failed to delete subtask',
  })
})
