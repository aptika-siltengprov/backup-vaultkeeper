import { beforeEach, expect, it, vi } from 'vitest'
import { fetchTaskLabels } from './fetch-task-labels'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('fetchTaskLabels fetches /api/task-labels and throws on non-ok', async () => {
  const labels = [{ id: 1, name: 'bug', color: 'red' }]
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(labels),
  } as Response)

  const controller = new AbortController()
  expect(await fetchTaskLabels(controller.signal)).toEqual(labels)
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/task-labels')
  expect(vi.mocked(fetch).mock.calls[0][1]?.signal).toBe(controller.signal)

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: false, status: 500 } as Response)
  await expect(fetchTaskLabels()).rejects.toThrow('Failed to fetch task labels')
})
