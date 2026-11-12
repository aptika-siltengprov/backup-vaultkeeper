import { beforeEach, expect, it, vi } from 'vitest'
import { updateMilestone } from './update-milestone'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('updateMilestone patches milestone and surfaces 409 unfinishedTaskCount', async () => {
  const updated = { id: 2, projectId: 5, name: 'v2.1', state: 'closed' }
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(updated),
  } as Response)

  expect(await updateMilestone(2, { state: 'closed' })).toEqual({
    success: true,
    data: updated,
  })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/milestones/2')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('PATCH')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 409,
    json: () =>
      Promise.resolve({
        message: 'Cannot close milestone with unfinished tasks',
        unfinishedTaskCount: 3,
      }),
  } as Response)

  expect(await updateMilestone(2, { state: 'closed' })).toEqual({
    success: false,
    error: 'Cannot close milestone with unfinished tasks',
    fieldErrors: undefined,
    unfinishedTaskCount: 3,
  })
})
