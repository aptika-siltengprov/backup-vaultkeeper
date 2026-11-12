import { beforeEach, expect, it, vi } from 'vitest'
import { archiveDoneTasks } from './archive-done-tasks'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/projects/:id/tasks/archive-done and returns archivedCount', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ archivedCount: 3 }),
  } as Response)

  const result = await archiveDoneTasks(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1/tasks/archive-done')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('POST')
  expect(result).toEqual({ success: true, archivedCount: 3 })
})

it('returns error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 400,
    json: () => Promise.resolve({ message: 'Project is archived' }),
  } as Response)

  const result = await archiveDoneTasks(1)

  expect(result).toEqual({ success: false, error: 'Project is archived' })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  const result = await archiveDoneTasks(1)

  expect(result).toEqual({ success: false, error: 'Request was cancelled' })
})
