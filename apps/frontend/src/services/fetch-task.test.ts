import { beforeEach, expect, it, vi } from 'vitest'
import { fetchTask } from './fetch-task'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('fetches /api/tasks/:taskKey with URL encoding and returns task detail', async () => {
  const mockDetail = { id: 1, taskKey: 'TM-1', title: 'Task 1' }
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockDetail),
  } as Response)

  const controller = new AbortController()
  const result = await fetchTask('TM/1', controller.signal)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/tasks/TM%2F1')
  expect(vi.mocked(fetch).mock.calls[0][1]?.signal).toBe(controller.signal)
  expect(result).toEqual(mockDetail)
})

it('throws on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Not found' }),
  } as Response)

  await expect(fetchTask('TM-999')).rejects.toThrow('Failed to fetch task')
})
