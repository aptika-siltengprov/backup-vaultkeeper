import { beforeEach, expect, it, vi } from 'vitest'
import { createTaskLabel } from './create-task-label'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('createTaskLabel posts /api/task-labels and returns validation error', async () => {
  const label = {
    id: 2,
    name: 'frontend',
    color: 'blue' as const,
    createdAt: '2026-11-12T00:00:00.000Z',
  }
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
