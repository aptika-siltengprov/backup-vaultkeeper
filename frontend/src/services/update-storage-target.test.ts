import { expect, it, vi, beforeEach } from 'vitest'
import { updateStorageTarget } from './update-storage-target'

const baseMockResponse = {
  id: 1,
  name: 'Local Target',
  type: 'local',
  status: 'active',
  description: 'Updated description',
  created_at: '2026-06-18T10:00:00.000Z',
  updated_at: '2026-06-19T10:00:00.000Z',
  deleted_at: null,
  local_path: '/mnt/updated',
  s3_endpoint: null,
  s3_region: null,
  s3_bucket: null,
  s3_path: null,
  s3_access_key: null,
  s3_secret_key: null,
  sftp_host: null,
  sftp_port: null,
  sftp_username: null,
  sftp_private_key: null,
  sftp_path: null,
}

beforeEach(() => {
  vi.restoreAllMocks()
})

it('sends PUT to /api/storage-targets/:id with correct local payload', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(baseMockResponse),
  } as Response)

  const input = {
    name: 'Updated Local',
    type: 'local' as const,
    status: 'active' as const,
    description: 'Updated',
    localPath: '/mnt/updated',
  }

  const result = await updateStorageTarget({ id: 1, values: input })

  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/storage-targets/1')
  expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('PUT')
  expect(JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')).toEqual({
    name: 'Updated Local',
    type: 'local',
    status: 'active',
    description: 'Updated',
    local_path: '/mnt/updated',
  })
  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.name).toBe('Local Target')
  }
})

it('sends PUT with correct S3 payload', async () => {
  const mockResponse = {
    ...baseMockResponse,
    id: 2,
    name: 'Updated S3',
    type: 's3',
    s3_endpoint: 'https://s3.custom.com',
    s3_bucket: 'my-bucket',
  }

  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  const input = {
    name: 'Updated S3',
    type: 's3' as const,
    status: 'active' as const,
    description: '',
    s3Endpoint: 'https://s3.custom.com',
    s3Bucket: 'my-bucket',
    s3AccessKey: 'new-access-key',
    s3SecretKey: 'new-secret-key',
  }

  const result = await updateStorageTarget({ id: 2, values: input })

  expect(JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')).toEqual({
    name: 'Updated S3',
    type: 's3',
    status: 'active',
    description: '',
    s3_endpoint: 'https://s3.custom.com',
    s3_bucket: 'my-bucket',
    s3_access_key: 'new-access-key',
    s3_secret_key: 'new-secret-key',
  })
  expect(result.success).toBe(true)
})

it('sends PUT with correct SFTP payload', async () => {
  const mockResponse = {
    ...baseMockResponse,
    id: 3,
    name: 'Updated SFTP',
    type: 'sftp',
    sftp_host: 'sftp.new.com',
    sftp_port: 2222,
    sftp_username: 'newuser',
    sftp_path: '/new/path',
  }

  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  const input = {
    name: 'Updated SFTP',
    type: 'sftp' as const,
    status: 'active' as const,
    description: '',
    sftpHost: 'sftp.new.com',
    sftpPort: 2222,
    sftpUsername: 'newuser',
    sftpPrivateKey: 'new-pem-key',
    sftpPath: '/new/path',
  }

  const result = await updateStorageTarget({ id: 3, values: input })

  expect(JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')).toEqual({
    name: 'Updated SFTP',
    type: 'sftp',
    status: 'active',
    description: '',
    sftp_host: 'sftp.new.com',
    sftp_port: 2222,
    sftp_username: 'newuser',
    sftp_private_key: 'new-pem-key',
    sftp_path: '/new/path',
  })
  expect(result.success).toBe(true)
})

it('omits empty secret fields from payload', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(baseMockResponse),
  } as Response)

  const input = {
    name: 'Updated Local',
    type: 's3' as const,
    status: 'active' as const,
    s3Endpoint: 'https://s3.custom.com',
    s3Bucket: 'my-bucket',
    s3AccessKey: '',
    s3SecretKey: '',
  }

  await updateStorageTarget({ id: 1, values: input })

  const body = JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')
  expect(body.s3_access_key).toBeUndefined()
  expect(body.s3_secret_key).toBeUndefined()
  expect(body.s3_endpoint).toBe('https://s3.custom.com')
})

it('maps field errors from snake_case to camelCase', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () =>
      Promise.resolve({
        message: 'Validation failed',
        fieldErrors: {
          local_path: ['Path is required for local type'],
          name: ['Name must be unique'],
        },
      }),
  } as Response)

  const input = {
    name: 'Duplicate',
    type: 'local' as const,
    status: 'active' as const,
    localPath: '',
  }

  const result = await updateStorageTarget({ id: 1, values: input })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Validation failed')
    expect(result.fieldErrors?.localPath).toEqual(['Path is required for local type'])
    expect(result.fieldErrors?.name).toEqual(['Name must be unique'])
    expect(result.fieldErrors?.local_path).toBeUndefined()
  }
})

it('handles AbortError gracefully', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(
    new DOMException('The operation was aborted', 'AbortError'),
  )

  const input = {
    name: 'Test',
    type: 'local' as const,
    status: 'active' as const,
  }

  const result = await updateStorageTarget({ id: 1, values: input })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Request was cancelled')
  }
})
