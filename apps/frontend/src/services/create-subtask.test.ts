import { beforeEach, expect, it, vi } from 'vitest'
import { createSubtask } from './create-subtask'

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
