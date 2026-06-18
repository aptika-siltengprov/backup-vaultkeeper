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

it('maps S3 input and sends POST with correct payload', async () => {
  const mockResponse = {
    id: 2,
    name: 'S3 Target',
    type: 's3',
    status: 'active',
    description: 'S3 storage',
    created_at: '2026-06-18T10:00:00.000Z',
    updated_at: '2026-06-18T10:00:00.000Z',
    deleted_at: null,
    s3_endpoint: 'https://s3.amazonaws.com',
    s3_region: 'us-east-1',
    s3_bucket: 'my-bucket',
    s3_path: 'backups',
    local_path: null,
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
    name: 'S3 Target',
    type: 's3' as const,
    status: 'active' as const,
    description: 'S3 storage',
    s3Endpoint: 'https://s3.amazonaws.com',
    s3Region: 'us-east-1',
    s3Bucket: 'my-bucket',
    s3AccessKey: 'AKIA123',
    s3SecretKey: 'secret123',
    s3Path: 'backups',
  }

  const result = await createStorageTarget({ values: input })

  expect(fetchSpy).toHaveBeenCalledWith(
    '/api/storage-targets',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        name: 'S3 Target',
        type: 's3',
        status: 'active',
        description: 'S3 storage',
        s3_endpoint: 'https://s3.amazonaws.com',
        s3_region: 'us-east-1',
        s3_bucket: 'my-bucket',
        s3_access_key: 'AKIA123',
        s3_secret_key: 'secret123',
        s3_path: 'backups',
      }),
    }),
  )

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.id).toBe(2)
    expect(result.data.s3Endpoint).toBe('https://s3.amazonaws.com')
  }
})

it('maps SFTP input and sends POST with correct payload', async () => {
  const mockResponse = {
    id: 3,
    name: 'SFTP Target',
    type: 'sftp',
    status: 'active',
    description: 'SFTP storage',
    created_at: '2026-06-18T10:00:00.000Z',
    updated_at: '2026-06-18T10:00:00.000Z',
    deleted_at: null,
    s3_endpoint: null,
    s3_region: null,
    s3_bucket: null,
    s3_path: null,
    local_path: null,
    sftp_host: 'sftp.example.com',
    sftp_port: 22,
    sftp_username: 'sftpuser',
    sftp_path: '/var/backups',
  }

  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: () => Promise.resolve(mockResponse),
  } as Response)

  const input = {
    name: 'SFTP Target',
    type: 'sftp' as const,
    status: 'active' as const,
    description: 'SFTP storage',
    sftpHost: 'sftp.example.com',
    sftpPort: 22,
    sftpUsername: 'sftpuser',
    sftpPrivateKey: 'pem-key',
    sftpPath: '/var/backups',
  }

  const result = await createStorageTarget({ values: input })

  expect(fetchSpy).toHaveBeenCalledWith(
    '/api/storage-targets',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        name: 'SFTP Target',
        type: 'sftp',
        status: 'active',
        description: 'SFTP storage',
        sftp_host: 'sftp.example.com',
        sftp_port: 22,
        sftp_username: 'sftpuser',
        sftp_private_key: 'pem-key',
        sftp_path: '/var/backups',
      }),
    }),
  )

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.id).toBe(3)
    expect(result.data.sftpHost).toBe('sftp.example.com')
  }
})

it('maps S3 and SFTP field errors correctly to camelCase', async () => {
  const mockErrorResponse = {
    message: 'Validation failed',
    fieldErrors: {
      s3_endpoint: ['s3_endpoint is required'],
      sftp_host: ['sftp_host is required'],
    },
  }

  vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: false,
    json: () => Promise.resolve(mockErrorResponse),
  } as Response)

  const input = {
    name: 'Invalid Target',
    type: 's3' as const,
    status: 'active' as const,
  }

  const result = await createStorageTarget({ values: input })

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error).toBe('Validation failed')
    expect(result.fieldErrors).toBeDefined()
    expect(result.fieldErrors?.s3Endpoint).toEqual(['s3_endpoint is required'])
    expect(result.fieldErrors?.sftpHost).toEqual(['sftp_host is required'])
    expect(result.fieldErrors?.s3_endpoint).toBeUndefined()
    expect(result.fieldErrors?.sftp_host).toBeUndefined()
  }
})
