import { beforeEach, expect, it, vi } from 'vitest'
import { createProject } from './create-project'

const mockProject = {
  id: 1,
  name: 'Task Manager',
  key: 'TM',
  emoji: '📦',
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/projects and returns created project', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockProject),
  } as Response)

  const result = await createProject({ name: 'Task Manager', key: 'TM', emoji: '📦' })

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('POST')
  expect(result).toEqual({ success: true, data: mockProject })
})

it('maps 409 conflict message to fieldErrors.key', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 409,
    json: () => Promise.resolve({ message: 'Project key already exists' }),
  } as Response)

  const result = await createProject({ name: 'Task Manager', key: 'TM', emoji: '📦' })

  expect(result).toEqual({
    success: false,
    error: 'Project key already exists',
    fieldErrors: { key: ['Project key already exists'] },
  })
})

it('returns fieldErrors on 400 validation failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 400,
    json: () =>
      Promise.resolve({
        message: 'Validation failed',
        fieldErrors: { name: ['Required'] },
      }),
  } as Response)

  const result = await createProject({ name: '', key: 'TM' })

  expect(result).toEqual({
    success: false,
    error: 'Validation failed',
    fieldErrors: { name: ['Required'] },
  })
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('Aborted', 'AbortError'))

  const result = await createProject({ name: 'Task Manager', key: 'TM' })

  expect(result).toEqual({ success: false, error: 'Request was cancelled' })
})

it('returns generic error on network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network down'))

  const result = await createProject({ name: 'Task Manager', key: 'TM' })

  expect(result).toEqual({ success: false, error: 'Network down' })
})
