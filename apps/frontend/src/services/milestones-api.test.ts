import { beforeEach, expect, it, vi } from 'vitest'
import { createMilestone, fetchProjectMilestones } from './milestones-api'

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

it('createMilestone posts payload and handles validation/abort errors', async () => {
  const created = { id: 2, projectId: 5, name: 'v2.0', state: 'open' }
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(created),
  } as Response)

  expect(await createMilestone(5, { name: 'v2.0' })).toEqual({ success: true, data: created })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/5/milestones')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('POST')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 400,
    json: () =>
      Promise.resolve({ message: 'Validation failed', fieldErrors: { name: 'Required' } }),
  } as Response)
  expect(await createMilestone(5, { name: '' })).toEqual({
    success: false,
    error: 'Validation failed',
    fieldErrors: { name: 'Required' },
  })

  vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))
  expect(await createMilestone(5, { name: 'v2.0' })).toEqual({
    success: false,
    error: 'Request was cancelled',
  })
})
