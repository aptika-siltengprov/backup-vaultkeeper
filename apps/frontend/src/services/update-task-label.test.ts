import { beforeEach, expect, it, vi } from 'vitest'
import { updateTaskLabel } from './update-task-label'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('updateTaskLabel patches /api/task-labels/:id and handles AbortError', async () => {
  const updated = {
    id: 2,
    name: 'ui',
    color: 'purple' as const,
    createdAt: '2026-11-12T00:00:00.000Z',
  }
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(updated),
  } as Response)

  expect(await updateTaskLabel(2, { name: 'ui', color: 'purple' })).toEqual({
    success: true,
    data: updated,
  })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/task-labels/2')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('PATCH')

  vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))
  expect(await updateTaskLabel(2, { name: 'ui' })).toEqual({
    success: false,
    error: 'Request was cancelled',
  })
})
