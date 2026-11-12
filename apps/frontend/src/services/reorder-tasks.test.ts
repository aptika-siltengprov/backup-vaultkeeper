import { beforeEach, expect, it, vi } from 'vitest'
import { reorderTasks } from './reorder-tasks'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/projects/:id/tasks/reorder', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ ok: true }),
  } as Response)

  const result = await reorderTasks(1, {
    status: 'in_progress',
    taskIds: [2, 1],
    sourceStatus: 'todo',
    sourceTaskIds: [3],
  })

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1/tasks/reorder')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('POST')
  expect(result).toEqual({ success: true })
})

it('returns error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 400,
    json: () => Promise.resolve({ message: 'Invalid task list' }),
  } as Response)

  const result = await reorderTasks(1, { status: 'todo', taskIds: [1] })

  expect(result).toEqual({ success: false, error: 'Invalid task list' })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  const result = await reorderTasks(1, { status: 'todo', taskIds: [1] })

  expect(result).toEqual({ success: false, error: 'Request was cancelled' })
})
