import { beforeEach, expect, it, vi } from 'vitest'
import { fetchArchivedTasks } from './fetch-archived-tasks'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('fetchArchivedTasks fetches all archived tasks or filters by projectId', async () => {
  const list = [{ id: 1, taskKey: 'APP-1', title: 'Done task' }]
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(list),
  } as Response)

  const controller = new AbortController()
  expect(await fetchArchivedTasks(undefined, controller.signal)).toEqual(list)
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/tasks/archived')
  expect(vi.mocked(fetch).mock.calls[0][1]?.signal).toBe(controller.signal)

  await fetchArchivedTasks(7)
  expect(vi.mocked(fetch).mock.calls[1][0]).toBe('/api/tasks/archived?projectId=7')
})

it('fetchArchivedTasks throws on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 500 } as Response)

  await expect(fetchArchivedTasks()).rejects.toThrow('Failed to fetch archived tasks')
})
