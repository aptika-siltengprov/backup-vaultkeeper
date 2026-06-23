import { expect, it, vi, beforeEach } from 'vitest'
import { cancelBackupJob } from './cancel-backup-job'

const mockJobId = 'bk_a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6'
const mockAppId = 1

const mockResponse = {
  id: mockJobId,
  app_id: mockAppId,
  status: 'rejected',
  error_message: 'Cancelled by user',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/backup-jobs/:jobId/cancel?app_id=:appId', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  await cancelBackupJob(mockAppId, mockJobId)

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe(`/api/backup-jobs/${mockJobId}/cancel?app_id=${mockAppId}`)
  expect(init?.method).toBe('POST')
})

it('returns success with true when API responds ok', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  const result = await cancelBackupJob(mockAppId, mockJobId)

  expect(result.success).toBe(true)
})

it('returns { success: false, error } on error response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({ message: 'Only active jobs can be cancelled' }),
  } as Response)

  const result = await cancelBackupJob(mockAppId, mockJobId)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Only active jobs can be cancelled')
  }
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await cancelBackupJob(mockAppId, mockJobId)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('returns generic error on network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await cancelBackupJob(mockAppId, mockJobId)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})

it('uses fallback message when error response lacks message field', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 400,
    json: () => Promise.resolve({}),
  } as Response)

  const result = await cancelBackupJob(mockAppId, mockJobId)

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

  const result = await cancelBackupJob(mockAppId, mockJobId)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request failed with status 500')
  }
})
