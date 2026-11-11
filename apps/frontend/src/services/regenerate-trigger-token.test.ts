import { expect, it, vi, beforeEach } from 'vitest'
import { regenerateTriggerToken } from './regenerate-trigger-token'

const mockResponse = {
  trigger_token: 'tr_a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/apps/:appId/trigger-token/regenerate', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  await regenerateTriggerToken(1)

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/apps/1/trigger-token/regenerate')
  expect(init?.method).toBe('POST')
})

it('returns success with mapped triggerToken', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  const result = await regenerateTriggerToken(1)

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.triggerToken).toBe(mockResponse.trigger_token)
  }
})

it('returns { success: false, error } on error response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'App not found' }),
  } as Response)

  const result = await regenerateTriggerToken(999)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('App not found')
  }
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await regenerateTriggerToken(1)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('returns generic error on network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await regenerateTriggerToken(1)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})

it('uses fallback message when error response lacks message field', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
    json: () => Promise.resolve({}),
  } as Response)

  const result = await regenerateTriggerToken(1)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Something went wrong')
  }
})

it('uses status text when error response JSON cannot be parsed', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
    json: () => Promise.reject(new Error('Invalid JSON')),
  } as Response)

  const result = await regenerateTriggerToken(1)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request failed with status 500')
  }
})
