import { expect, it, vi, beforeEach } from 'vitest'
import { fetchApps, fetchApp } from './fetch-apps'

const mockAppItems = [
  {
    id: 1,
    name: 'Test App',
    url: 'https://test.com',
    description: 'A test app',
    status: 'active',
    logo_path: null,
    tags: ['tag1'],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    backup_schedule: '0 2 * * *',
  },
]

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends GET to /api/apps and returns mapped App[]', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppItems),
  } as Response)

  const result = await fetchApps()

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/apps')
  expect(result).toHaveLength(1)
  expect(result[0].id).toBe(1)
  expect(result[0].name).toBe('Test App')
  expect(result[0].logoPath).toBeNull()
  expect(result[0].createdAt).toBe('2026-01-01T00:00:00Z')
})

it('throws error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 500,
    json: () => Promise.resolve({ message: 'Server error' }),
  } as Response)

  await expect(fetchApps()).rejects.toThrow('Failed to fetch apps')
})

it('fetchApp sends GET to /api/apps/:id and returns mapped App', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockAppItems[0]),
  } as Response)

  const result = await fetchApp(1)

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/apps/1')
  expect(result.id).toBe(1)
  expect(result.name).toBe('Test App')
  expect(result.logoPath).toBeNull()
  expect(result.createdAt).toBe('2026-01-01T00:00:00Z')
})

it('fetchApp throws error on non-ok response', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    status: 404,
    json: () => Promise.resolve({ message: 'Not found' }),
  } as Response)

  await expect(fetchApp(99)).rejects.toThrow('Failed to fetch app')
})
