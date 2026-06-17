import { expect, it, vi, beforeEach } from 'vitest'
import { revokeAppKey } from './revoke-app-key'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends DELETE to /api/apps/:appId/keys/:keyId', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    status: 204,
  } as Response)

  await revokeAppKey({ appId: 5, keyId: 10 })

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/apps/5/keys/10')
  expect(init?.method).toBe('DELETE')
})

it('returns success: true with message on 204 No Content', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    status: 204,
  } as Response)

  const result = await revokeAppKey({ appId: 1, keyId: 2 })

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.message).toBe('Key revoked successfully')
  }
})

it('returns success: false with server message on error response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'Key not found' }),
  } as Response)

  const result = await revokeAppKey({ appId: 1, keyId: 999 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Key not found')
  }
})

it('returns success: false with default error message when no error message returned', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({}),
  } as Response)

  const result = await revokeAppKey({ appId: 1, keyId: 999 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Failed to revoke key')
  }
})

it('handles AbortError by returning request cancelled message', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await revokeAppKey({ appId: 1, keyId: 2 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('handles network failure by returning error message', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await revokeAppKey({ appId: 1, keyId: 2 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
