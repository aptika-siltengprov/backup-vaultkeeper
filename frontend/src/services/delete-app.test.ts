import { expect, it, vi, beforeEach } from 'vitest'
import { deleteApp } from './delete-app'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends DELETE to /api/apps/:id', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({}),
  } as Response)

  await deleteApp({ appId: 1 })

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/apps/1')
  expect(init?.method).toBe('DELETE')
})

it('returns { success: true } on 200', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({}),
  } as Response)

  const result = await deleteApp({ appId: 1 })

  expect(result.success).toBe(true)
})

it('returns { success: false, error } on failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'App not found' }),
  } as Response)

  const result = await deleteApp({ appId: 999 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('App not found')
  }
})

it('handles AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await deleteApp({ appId: 1 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('handles network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await deleteApp({ appId: 1 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
