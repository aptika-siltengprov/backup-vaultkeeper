import { expect, it, vi, beforeEach } from 'vitest'
import { triggerBackup } from './trigger-backup'

const mockJobResponse = {
  id: 'bk_123',
  app_id: 1,
  storage_target_id: 2,
  triggered_by: 'manual',
  status: 'triggered',
  triggered_at: '2026-06-21T12:00:00.000Z',
  started_at: null,
  completed_at: null,
  bytes_uploaded: null,
  duration_seconds: null,
  error_message: null,
  callback_url: 'http://localhost/api/backup-jobs/bk_123/result',
  created_at: '2026-06-21T12:00:00.000Z',
  updated_at: '2026-06-21T12:00:00.000Z',
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends POST to /api/backup-jobs/trigger with JSON body', async () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: () => Promise.resolve(mockJobResponse),
  } as Response)

  await triggerBackup(1, 2)

  expect(fetchSpy).toHaveBeenCalledTimes(1)
  const [url, init] = fetchSpy.mock.calls[0]
  expect(url).toBe('/api/backup-jobs/trigger')
  expect(init?.method).toBe('POST')
  expect(init?.headers).toEqual({ 'Content-Type': 'application/json' })
  expect(init?.body).toBe(JSON.stringify({ app_id: 1, storage_target_id: 2 }))
})

it('returns success with mapped BackupJob data', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: () => Promise.resolve(mockJobResponse),
  } as Response)

  const result = await triggerBackup(1, 2)

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.id).toBe('bk_123')
    expect(result.data.appId).toBe(1)
    expect(result.data.storageTargetId).toBe(2)
    expect(result.data.triggeredBy).toBe('manual')
    expect(result.data.status).toBe('triggered')
    expect(result.data.triggeredAt).toBe('2026-06-21T12:00:00.000Z')
    expect(result.data.callbackUrl).toBe('http://localhost/api/backup-jobs/bk_123/result')
  }
})

it('returns 502 rejected job error_message on App unreachable/rejection', async () => {
  const rejectedJob = {
    ...mockJobResponse,
    status: 'rejected',
    error_message: 'App unreachable or timed out',
  }

  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 502,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: () => Promise.resolve(rejectedJob),
  } as Response)

  const result = await triggerBackup(1, 2)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('App unreachable or timed out')
  }
})

it('returns error message from server when status is 400/409', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 409,
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: () => Promise.resolve({ message: 'A backup is already in progress' }),
  } as Response)

  const result = await triggerBackup(1, 2)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('A backup is already in progress')
  }
})

it('returns cancellation message on AbortError', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const result = await triggerBackup(1, 2)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})

it('returns generic error on network failure', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

  const result = await triggerBackup(1, 2)

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Network error')
  }
})
