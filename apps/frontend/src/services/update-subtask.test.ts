import { beforeEach, expect, it, vi } from 'vitest'
import { updateSubtask } from './update-subtask'

beforeEach(() => {
  vi.restoreAllMocks()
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
