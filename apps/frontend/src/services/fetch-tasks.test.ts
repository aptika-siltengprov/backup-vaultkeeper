import { beforeEach, expect, it, vi } from 'vitest'
import { fetchProjectTasks } from './fetch-tasks'

const mockTask = {
  id: 1,
  projectId: 1,
  taskNumber: 1,
  taskKey: 'TM-1',
  title: 'Test task',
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
it('fetches tasks for a project', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve([mockTask]),
  } as Response)

  const result = await fetchProjectTasks(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1/tasks')
  expect(result).toEqual([mockTask])
})

it('throws on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
    json: () => Promise.resolve({ message: 'Server error' }),
  } as Response)

  await expect(fetchProjectTasks(1)).rejects.toThrow('Failed to fetch project tasks')
})
