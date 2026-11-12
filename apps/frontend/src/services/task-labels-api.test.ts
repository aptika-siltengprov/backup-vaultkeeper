import { beforeEach, expect, it, vi } from 'vitest'
import {
  createTaskLabel,
  deleteTaskLabel,
  fetchTaskLabels,
  updateTaskLabel,
} from './task-labels-api'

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

it('createTaskLabel posts /api/task-labels and returns validation error', async () => {
  const label = { id: 2, name: 'frontend', color: 'blue' }
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(label),
  } as Response)

  expect(await createTaskLabel({ name: 'frontend', color: 'blue' })).toEqual({
    success: true,
    data: label,
  })
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('POST')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 409,
    json: () => Promise.resolve({ message: 'Label exists' }),
  } as Response)
  expect(await createTaskLabel({ name: 'frontend', color: 'blue' })).toEqual({
    success: false,
    error: 'Label exists',
    fieldErrors: undefined,
  })
})

it('updateTaskLabel patches /api/task-labels/:id and handles AbortError', async () => {
  const updated = { id: 2, name: 'ui', color: 'purple' }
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

it('deleteTaskLabel sends DELETE /api/task-labels/:id and handles fallback error', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: true, status: 204 } as Response)
  expect(await deleteTaskLabel(2)).toEqual({ success: true })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/task-labels/2')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('DELETE')

  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
    ok: false,
    status: 500,
    json: () => Promise.reject(new SyntaxError('bad json')),
  } as Response)
  expect(await deleteTaskLabel(2)).toEqual({
    success: false,
    error: 'Failed to delete label',
  })
})
