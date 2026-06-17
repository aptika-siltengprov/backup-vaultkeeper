import { expect, it, vi, beforeEach } from 'vitest'
import { createAppKey } from './create-app-key'

const mockSuccessResponse = {
  id: 1,
  label: 'Production Key',
  key: 'mw_7f3a8c2e9b1d4f6a0c3e5d8b7a9f0c2e4d6a8b0c3e5f7a9b1d4f6a0c2e3d5f7',
  key_prefix: 'mw_7f3a',
  created_at: '2026-06-10T12:00:00.000Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/apps/:appId/keys with JSON body', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockSuccessResponse),
  } as Response)

  await createAppKey(1, { values: { label: 'Production Key' } })

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/apps/1/keys')
  expect(init?.method).toBe('POST')
  expect(init?.headers).toEqual({ 'Content-Type': 'application/json' })
  expect(init?.body).toBe(JSON.stringify({ label: 'Production Key' }))
})

it('returns success with mapped AppKeyCreateResponse', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockSuccessResponse),
  } as Response)

  const result = await createAppKey(1, { values: { label: 'Production Key' } })

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.id).toBe(1)
    expect(result.data.label).toBe('Production Key')
    expect(result.data.key).toBe(mockSuccessResponse.key)
    expect(result.data.keyPrefix).toBe('mw_7f3a')
    expect(result.data.createdAt).toBe('2026-06-10T12:00:00.000Z')
  }
})

it('returns { success: false, error } on error response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'Label already exists' }),
  } as Response)

  const result = await createAppKey(1, { values: { label: 'Duplicate' } })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Label already exists')
  }
})

it('returns fieldErrors when server sends them', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () =>
      Promise.resolve({
        message: 'Validation failed',
        fieldErrors: { label: ['Label is too long'] },
      }),
  } as Response)

  const result = await createAppKey(1, { values: { label: 'Too long label' } })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.fieldErrors).toEqual({ label: ['Label is too long'] })
  }
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await createAppKey(1, { values: { label: 'Cancelled' } })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('returns generic error on network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await createAppKey(1, { values: { label: 'Failing' } })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
