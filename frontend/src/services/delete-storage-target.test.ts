import { expect, it, vi, beforeEach } from 'vitest'
import { deleteStorageTarget } from './delete-storage-target'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends DELETE to /api/storage-targets/:id', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({}),
  } as Response)

  await deleteStorageTarget({ id: 1 })

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/storage-targets/1')
  expect(init?.method).toBe('DELETE')
})

it('returns { success: true } on 200', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({}),
  } as Response)

  const result = await deleteStorageTarget({ id: 1 })

  expect(result.success).toBe(true)
})

it('returns { success: false, error } on failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'Storage target not found' }),
  } as Response)

  const result = await deleteStorageTarget({ id: 999 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Storage target not found')
  }
})

it('handles AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await deleteStorageTarget({ id: 1 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('handles network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await deleteStorageTarget({ id: 1 })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
