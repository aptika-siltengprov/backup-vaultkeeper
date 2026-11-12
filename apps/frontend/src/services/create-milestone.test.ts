import { beforeEach, expect, it, vi } from 'vitest'
import { createMilestone } from './create-milestone'

beforeEach(() => {
  vi.restoreAllMocks()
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
      Promise.resolve({ message: 'Validation failed', fieldErrors: { name: ['Required'] } }),
  } as Response)
  expect(await createMilestone(5, { name: '' })).toEqual({
    success: false,
    error: 'Validation failed',
    fieldErrors: { name: ['Required'] },
  })

  vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))
  expect(await createMilestone(5, { name: 'v2.0' })).toEqual({
    success: false,
    error: 'Request was cancelled',
  })
})
