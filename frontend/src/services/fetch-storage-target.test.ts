import { expect, it, vi, beforeEach } from 'vitest'
import { fetchStorageTarget } from './fetch-storage-target'

const mockTargetResponse = {
  id: 1,
  name: 'S3 Target',
  type: 's3',
  status: 'active',
  description: 'S3 description',
  created_at: '2026-06-18T10:00:00.000Z',
  updated_at: '2026-06-18T10:00:00.000Z',
  deleted_at: null,
  s3_endpoint: 's3.amazonaws.com',
  s3_region: 'us-east-1',
  s3_bucket: 'my-bucket',
  s3_access_key: '****AKIA',
  s3_secret_key: '****secret',
  s3_path: '/backups',
  local_path: null,
  sftp_host: null,
  sftp_port: null,
  sftp_username: null,
  sftp_private_key: null,
  sftp_path: null,
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends GET to /api/storage-targets/:id and returns mapped StorageTarget', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockTargetResponse),
  } as Response)

  const result = await fetchStorageTarget(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/storage-targets/1')
  expect(result.id).toBe(1)
  expect(result.name).toBe('S3 Target')
  expect(result.s3Endpoint).toBe('s3.amazonaws.com')
  expect(result.s3AccessKey).toBe('****AKIA')
  expect(result.createdAt).toBe('2026-06-18T10:00:00.000Z')
})

it('throws error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
  } as Response)

  await expect(fetchStorageTarget(999)).rejects.toThrow('Failed to fetch storage target')
})

it('passes AbortSignal through to fetch', async () => {
  const signal = new AbortController().signal
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockTargetResponse),
  } as Response)

  await fetchStorageTarget(1, signal)

  expect(fetchSpy).toHaveBeenCalledWith('/api/storage-targets/1', { signal })
})
