import { expect, it, vi, beforeEach } from 'vitest'
import { listBackupJobs } from './list-backup-jobs'

const mockJobResponse = [
  {
    id: 'bk_1',
    app_id: 1,
    storage_target_id: 2,
    storage_target_name: 'S3 Target',
    triggered_by: 'manual',
    status: 'success',
    triggered_at: '2026-06-21T12:00:00Z',
    started_at: '2026-06-21T12:00:05Z',
    completed_at: '2026-06-21T12:00:45Z',
    bytes_uploaded: 1048576,
    duration_seconds: 40,
    error_message: null,
    callback_url: 'http://localhost/callback',
    created_at: '2026-06-21T12:00:00Z',
    updated_at: '2026-06-21T12:00:45Z',
  },
]

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends GET to /api/backup-jobs?app_id=:id and returns mapped BackupJob[]', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockJobResponse),
  } as Response)

  const result = await listBackupJobs(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/backup-jobs?app_id=1')
  expect(result).toHaveLength(1)
  expect(result[0].id).toBe('bk_1')
  expect(result[0].appId).toBe(1)
  expect(result[0].storageTargetId).toBe(2)
  expect(result[0].storageTargetName).toBe('S3 Target')
  expect(result[0].triggeredBy).toBe('manual')
  expect(result[0].status).toBe('success')
  expect(result[0].triggeredAt).toBe('2026-06-21T12:00:00Z')
  expect(result[0].bytesUploaded).toBe(1048576)
  expect(result[0].durationSeconds).toBe(40)
  expect(result[0].errorMessage).toBeNull()
})

it('maps triggered_by=scheduled correctly', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () =>
      Promise.resolve([
        {
          ...mockJobResponse[0],
          triggered_by: 'scheduled',
        },
      ]),
  } as Response)

  const result = await listBackupJobs(1)

  expect(result[0].triggeredBy).toBe('scheduled')
})

it('throws error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
  } as Response)

  await expect(listBackupJobs(1)).rejects.toThrow('Failed to fetch backup history')
})
