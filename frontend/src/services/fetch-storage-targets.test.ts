import { expect, it, vi, beforeEach } from 'vitest'
import { fetchStorageTargets } from './fetch-storage-targets'

const mockTargetsResponse = [
  {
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
    s3_path: '/backups',
  },
]

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends GET to /api/storage-targets and returns mapped StorageTarget[]', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockTargetsResponse),
  } as Response)

  const result = await fetchStorageTargets()

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/storage-targets')
  expect(result).toHaveLength(1)
  expect(result[0].id).toBe(1)
  expect(result[0].name).toBe('S3 Target')
  expect(result[0].s3Endpoint).toBe('s3.amazonaws.com')
  expect(result[0].createdAt).toBe('2026-06-18T10:00:00.000Z')
})

it('throws error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
  } as Response)

  await expect(fetchStorageTargets()).rejects.toThrow('Failed to fetch storage targets')
})
