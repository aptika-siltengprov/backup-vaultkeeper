import { beforeEach, expect, it, vi } from 'vitest'
import { createTask } from './create-task'

const mockTask = {
  id: 10,
  projectId: 1,
  taskNumber: 10,
  taskKey: 'TM-10',
  title: 'New task',
  descriptionMarkdown: '',
  status: 'todo' as const,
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

it('sends POST to /api/projects/:id/tasks and returns created task', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockTask),
  } as Response)

  const result = await createTask(1, { title: 'New task', status: 'todo' })

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1/tasks')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('POST')
  expect(result).toEqual({ success: true, data: mockTask })
})

it('returns error and fieldErrors on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 400,
    json: () => Promise.resolve({ message: 'Invalid title', fieldErrors: { title: ['Required'] } }),
  } as Response)

  const result = await createTask(1, { title: '' })

  expect(result).toEqual({
    success: false,
    error: 'Invalid title',
    fieldErrors: { title: ['Required'] },
  })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  const result = await createTask(1, { title: 'New task' })

  expect(result).toEqual({ success: false, error: 'Request was cancelled' })
})

it('handles non-JSON error responses without crashing', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 502,
    json: () => Promise.reject(new SyntaxError('Unexpected token < in JSON at position 0')),
  } as Response)

  const result = await createTask(1, { title: 'New task' })

  expect(result).toEqual({
    success: false,
    error: 'Failed to create task',
    fieldErrors: undefined,
  })
})
