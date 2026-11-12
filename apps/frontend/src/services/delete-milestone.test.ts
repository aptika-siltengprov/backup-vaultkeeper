import { beforeEach, expect, it, vi } from 'vitest'
import { deleteMilestone } from './delete-milestone'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('deleteMilestone deletes milestone and handles errors', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: true, status: 204 } as Response)
  expect(await deleteMilestone(2)).toEqual({ success: true })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/milestones/2')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('DELETE')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Milestone not found' }),
  } as Response)
  expect(await deleteMilestone(2)).toEqual({
    success: false,
    error: 'Milestone not found',
  })

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 500,
    json: () => Promise.reject(new SyntaxError('bad json')),
  } as Response)
  expect(await deleteMilestone(2)).toEqual({
    success: false,
    error: 'Failed to delete milestone',
  })
})
