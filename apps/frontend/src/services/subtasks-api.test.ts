import { beforeEach, expect, it, vi } from 'vitest'
import { createSubtask, deleteSubtask, updateSubtask } from './subtasks-api'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('createSubtask posts to /api/tasks/:taskId/subtasks and handles errors', async () => {
  const subtask = { id: 10, taskId: 1, title: 'Step 1', isDone: false, position: 0 }
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(subtask),
  } as Response)

  expect(await createSubtask(1, { title: 'Step 1' })).toEqual({ success: true, data: subtask })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/tasks/1/subtasks')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('POST')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 400,
    json: () => Promise.resolve({ message: 'Title required' }),
  } as Response)
  expect(await createSubtask(1, { title: '' })).toEqual({
    success: false,
    error: 'Title required',
  })
})

it('updateSubtask patches /api/subtasks/:subtaskId and handles AbortError', async () => {
  const updated = { id: 10, taskId: 1, title: 'Step 1', isDone: true, position: 0 }
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(updated),
  } as Response)

  expect(await updateSubtask(10, { isDone: true })).toEqual({ success: true, data: updated })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/subtasks/10')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('PATCH')

  vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))
  expect(await updateSubtask(10, { isDone: false })).toEqual({
    success: false,
    error: 'Request was cancelled',
  })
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
