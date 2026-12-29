import { beforeEach, expect, it, vi } from 'vitest'
import { updateTask } from './update-task'

const mockTask = {
  id: 1,
  projectId: 1,
  taskNumber: 1,
  taskKey: 'TM-1',
  title: 'Updated task',
  descriptionMarkdown: '',
  status: 'testing' as const,
  priority: 'medium' as const,
  type: 'feature' as const,
  dueDate: null,
  milestoneId: null,
  milestone: null,
  labels: [],
  subtaskCounts: { total: 0, completed: 0 },
  commentCount: 0,
  position: 0,
  archivedAt: null,
  createdAt: '2026-11-12T00:00:00Z',
  updatedAt: '2026-11-12T00:00:00Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends PATCH to /api/tasks/:id and returns updated task', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockTask),
  } as Response)

  const result = await updateTask(1, { status: 'testing' })

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/tasks/1')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('PATCH')
  expect(result).toEqual({ success: true, data: mockTask })
})

it('returns error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Task not found' }),
  } as Response)

  const result = await updateTask(99, { status: 'done' })

  expect(result).toEqual({ success: false, error: 'Task not found', fieldErrors: undefined })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  const result = await updateTask(1, { status: 'done' })

  expect(result).toEqual({ success: false, error: 'Request was cancelled' })
})
