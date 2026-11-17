import { expect, it, vi, beforeEach } from 'vitest'
import { fetchAppKeys, fetchGlobalKeys } from './fetch-app-keys'

const mockAppKeyItems = [
  {
    id: 1,
    label: 'Production',
    key_prefix: 'prod_',
    last_used_at: '2026-06-01T00:00:00Z',
    revoked_at: null,
    created_at: '2026-01-01T00:00:00Z',
  },
]

const mockGlobalKeyItems = [
  {
    id: 1,
    label: 'Production',
    key_prefix: 'prod_',
    last_used_at: '2026-06-01T00:00:00Z',
    revoked_at: null,
    created_at: '2026-01-01T00:00:00Z',
    project_id: 1,
    project_name: 'Test App',
  },
]

beforeEach(() => {
  vi.restoreAllMocks()
})

it('fetchAppKeys sends GET to /api/projects/:id/backup-keys and returns mapped AppKeyMetadata[]', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppKeyItems),
  } as Response)

  const result = await fetchAppKeys(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/projects/1/backup-keys')
  expect(result).toHaveLength(1)
  expect(result[0].id).toBe(1)
  expect(result[0].keyPrefix).toBe('prod_')
  expect(result[0].createdAt).toBe('2026-01-01T00:00:00Z')
})

it('fetchAppKeys throws error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Not found' }),
  } as Response)

  await expect(fetchAppKeys(99)).rejects.toThrow('Failed to fetch keys')
})

it('fetchGlobalKeys sends GET to /api/backup-keys and returns mapped GlobalAppKey[]', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockGlobalKeyItems),
  } as Response)

  const result = await fetchGlobalKeys()

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/backup-keys')
  expect(result).toHaveLength(1)
  expect(result[0].id).toBe(1)
  expect(result[0].appId).toBe(1)
  expect(result[0].appName).toBe('Test App')
})

it('fetchGlobalKeys throws error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
    json: () => Promise.resolve({ message: 'Server error' }),
  } as Response)

  await expect(fetchGlobalKeys()).rejects.toThrow('Failed to fetch app keys')
})
