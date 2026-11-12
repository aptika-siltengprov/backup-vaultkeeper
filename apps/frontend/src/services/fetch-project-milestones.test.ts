import { beforeEach, expect, it, vi } from 'vitest'
import { fetchProjectMilestones } from './fetch-project-milestones'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('fetchProjectMilestones fetches project milestones with abort signal', async () => {
  const list = [{ id: 1, projectId: 5, name: 'v1.0', state: 'open' }]
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(list),
  } as Response)

  const controller = new AbortController()
  const result = await fetchProjectMilestones(5, controller.signal)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/5/milestones')
  expect(vi.mocked(fetch).mock.calls[0][1]?.signal).toBe(controller.signal)
  expect(result).toEqual(list)
})

it('fetchProjectMilestones throws on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 500 } as Response)

  await expect(fetchProjectMilestones(5)).rejects.toThrow('Failed to fetch milestones')
})
