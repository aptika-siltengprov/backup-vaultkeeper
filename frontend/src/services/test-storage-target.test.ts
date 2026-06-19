import { expect, it, vi, beforeEach } from 'vitest'
import { testStorageTarget } from './test-storage-target'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/storage-targets/:id/test', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ success: true, message: 'Connection successful' }),
  } as Response)

  await testStorageTarget({ id: 1 })

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/storage-targets/1/test')
  expect(init?.method).toBe('POST')
})

it('returns { success: true, message } on 200', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ success: true, message: 'Connection successful' }),
  } as Response)

  const result = await testStorageTarget({ id: 1 })

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.message).toBe('Connection successful')
  }
})

it('returns { success: false, error } on failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'Storage target not found' }),
  } as Response)

  const result = await testStorageTarget({ id: 999 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Storage target not found')
  }
})

it('handles AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await testStorageTarget({ id: 1 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('handles network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await testStorageTarget({ id: 1 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
