import { expect, it, vi, beforeEach } from 'vitest'
import { createStorageTarget } from './create-storage-target'

beforeEach(() => {
  vi.restoreAllMocks()
})

it('maps input and sends POST to /api/storage-targets', async () => {
  const mockResponse = {
    id: 1,
    name: 'Local Target',
    type: 'local',
    status: 'active',
    description: 'A local backup directory',
    created_at: '2026-06-18T10:00:00.000Z',
    updated_at: '2026-06-18T10:00:00.000Z',
    deleted_at: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_path: null,
    local_path: '/var/backups',
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_path: null,
  }

  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  const input = {
    name: 'Local Target',
    type: 'local' as const,
    status: 'active' as const,
    description: 'A local backup directory',
    localPath: '/var/backups',
  }

  const result = await createStorageTarget({ values: input })

  expect(fetchSpy).toHaveBeenCalledWith(
    '/api/storage-targets',
    expect.objectContaining({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Local Target',
        type: 'local',
        status: 'active',
        description: 'A local backup directory',
        local_path: '/var/backups',
      }),
    }),
  )

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.id).toBe(1)
    expect(result.data.name).toBe('Local Target')
    expect(result.data.localPath).toBe('/var/backups')
  }
})

it('maps field errors from local_path to localPath', async () => {
  const mockErrorResponse = {
    message: 'Validation failed',
    fieldErrors: {
      local_path: ['local_path is required for local type'],
      name: ['Name must be unique'],
    },
  }

  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve(mockErrorResponse),
  } as Response)

  const input = {
    name: 'Local Target',
    type: 'local' as const,
    status: 'active' as const,
    description: 'A local backup directory',
    localPath: '',
  }

  const result = await createStorageTarget({ values: input })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Validation failed')
    expect(result.fieldErrors).toBeDefined()
    expect(result.fieldErrors?.localPath).toEqual(['local_path is required for local type'])
    expect(result.fieldErrors?.name).toEqual(['Name must be unique'])
    expect(result.fieldErrors?.local_path).toBeUndefined()
  }
})
