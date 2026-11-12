import { beforeEach, expect, it, vi } from 'vitest'
import { deleteTask } from './delete-task'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends DELETE to /api/tasks/:id and returns success', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 204 } as Response)

  const result = await deleteTask(42)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/tasks/42')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('DELETE')
  expect(result).toEqual({ success: true })
})

it('returns API message on non-ok JSON response and fallback on invalid JSON', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Task not found' }),
  } as Response)
  expect(await deleteTask(99)).toEqual({ success: false, error: 'Task not found' })

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 500,
    json: () => Promise.reject(new SyntaxError('bad json')),
  } as Response)
  expect(await deleteTask(99)).toEqual({ success: false, error: 'Failed to delete task' })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  expect(await deleteTask(1)).toEqual({ success: false, error: 'Request was cancelled' })
})
