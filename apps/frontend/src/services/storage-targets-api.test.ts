import { expect, it, vi, beforeEach, describe } from 'vitest'
import { list, get, create, update, remove, testConnection } from './storage-targets-api'

beforeEach(() => {
  vi.restoreAllMocks()
})

// ============================================================================
// list()
// ============================================================================

describe('list', () => {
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

  it('sends GET to /api/storage-targets and returns mapped StorageTarget[]', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockTargetsResponse),
    } as Response)

    const result = await list()

    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/storage-targets')
    expect(result).toHaveLength(1)
    const s3Target = result[0]
    expect(s3Target.type).toBe('s3')
    if (s3Target.type === 's3') {
      expect(s3Target.s3Endpoint).toBe('s3.amazonaws.com')
    }
    expect(s3Target.createdAt).toBe('2026-06-18T10:00:00.000Z')
  })

  it('throws error on non-ok response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 500,
    } as Response)

    await expect(list()).rejects.toThrow('Failed to fetch storage targets')
  })
})

// ============================================================================
// get()
// ============================================================================

describe('get', () => {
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

  it('sends GET to /api/storage-targets/:id and returns mapped StorageTarget', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockTargetResponse),
    } as Response)

    const result = await get(1)

    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/storage-targets/1')
    expect(result.id).toBe(1)
    expect(result.name).toBe('S3 Target')
    expect(result.type).toBe('s3')
    if (result.type === 's3') {
      expect(result.s3Endpoint).toBe('s3.amazonaws.com')
      expect(result.s3AccessKey).toBe('****AKIA')
    }
    expect(result.createdAt).toBe('2026-06-18T10:00:00.000Z')
  })

  it('throws error on non-ok response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 404,
    } as Response)

    await expect(get(999)).rejects.toThrow('Failed to fetch storage target')
  })

  it('passes AbortSignal through to fetch', async () => {
    const signal = new AbortController().signal
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockTargetResponse),
    } as Response)

    await get(1, signal)

    expect(fetchSpy).toHaveBeenCalledWith('/api/storage-targets/1', { signal })
  })
})

// ============================================================================
// create()
// ============================================================================

describe('create', () => {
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

    const result = await create(input)

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/storage-targets',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      expect(result.data.type).toBe('local')
      if (result.data.type === 'local') {
        expect(result.data.localPath).toBe('/var/backups')
      }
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

    const result = await create(input)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Validation failed')
      expect(result.fieldErrors).toBeDefined()
      expect(result.fieldErrors?.localPath).toEqual(['local_path is required for local type'])
      expect(result.fieldErrors?.name).toEqual(['Name must be unique'])
      expect(result.fieldErrors?.local_path).toBeUndefined()
    }
  })

  it('handles AbortError', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new DOMException('The operation was aborted', 'AbortError'),
    )

    const input = {
      name: 'Test',
      type: 'local' as const,
      status: 'active' as const,
    }

    const result = await create(input)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Request was cancelled')
    }
  })

  it('maps sftpPassword to sftp_password in create payload', async () => {
    const mockResponse = {
      id: 2,
      name: 'SFTP Target',
      type: 'sftp',
      status: 'active',
      description: 'SFTP target description',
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
      sftp_username: 'backup-user',
      sftp_private_key: null,
      sftp_password: '••••••••',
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
      description: 'SFTP target description',
      sftpHost: 'sftp.example.com',
      sftpPort: 22,
      sftpUsername: 'backup-user',
      sftpPassword: 'password123',
      sftpPath: '/var/backups',
    }

    const result = await create(input)

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/storage-targets',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'SFTP Target',
          type: 'sftp',
          status: 'active',
          description: 'SFTP target description',
          sftp_host: 'sftp.example.com',
          sftp_port: 22,
          sftp_username: 'backup-user',
          sftp_private_key: undefined,
          sftp_password: 'password123',
          sftp_path: '/var/backups',
        }),
      }),
    )

    expect(result.success).toBe(true)
  })
})

// ============================================================================
// update()
// ============================================================================

describe('update', () => {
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

  it('sends PUT to /api/storage-targets/:id with correct payload', async () => {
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

    const result = await update(1, input)

    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/storage-targets/1')
    expect(vi.mocked(fetch).mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')).toEqual({
      name: 'Updated Local',
      status: 'active',
      description: 'Updated',
      local_path: '/mnt/updated',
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

    await update(1, input)

    const body = JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')
    expect(body.s3_access_key).toBeUndefined()
    expect(body.s3_secret_key).toBeUndefined()
    expect(body.s3_endpoint).toBe('https://s3.custom.com')
  })

  it('maps sftpPassword in update payload when non-empty, and omits when empty', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(baseMockResponse),
    } as Response)

    const inputWithPass = {
      name: 'Updated SFTP',
      type: 'sftp' as const,
      status: 'active' as const,
      sftpHost: 'sftp.example.com',
      sftpPort: 22,
      sftpUsername: 'backup-user',
      sftpPassword: 'new-password',
      sftpPath: '/var/backups',
    }

    await update(1, inputWithPass)

    let body = JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')
    expect(body.sftp_password).toBe('new-password')

    const inputWithoutPass = {
      name: 'Updated SFTP',
      type: 'sftp' as const,
      status: 'active' as const,
      sftpHost: 'sftp.example.com',
      sftpPort: 22,
      sftpUsername: 'backup-user',
      sftpPassword: '',
      sftpPath: '/var/backups',
    }

    vi.mocked(fetch).mockClear()

    await update(1, inputWithoutPass)

    body = JSON.parse((vi.mocked(fetch).mock.calls[0][1]?.body as string) || '{}')
    expect(body.sftp_password).toBeUndefined()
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

    const result = await update(1, input)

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

    const result = await update(1, input)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Request was cancelled')
    }
  })
})

// ============================================================================
// remove()
// ============================================================================

describe('remove', () => {
  it('sends DELETE to /api/storage-targets/:id', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    } as Response)

    await remove(1)

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('/api/storage-targets/1')
    expect(init?.method).toBe('DELETE')
  })

  it('returns { success: true } on 200', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    } as Response)

    const result = await remove(1)

    expect(result.success).toBe(true)
  })

  it('returns { success: false, error } on failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Storage target not found' }),
    } as Response)

    const result = await remove(999)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Storage target not found')
    }
  })

  it('handles AbortError', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new DOMException('The operation was aborted', 'AbortError'),
    )

    const result = await remove(1)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Request was cancelled')
    }
  })

  it('handles network failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

    const result = await remove(1)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Network error')
    }
  })
})

// ============================================================================
// testConnection()
// ============================================================================

describe('testConnection', () => {
  it('sends POST to /api/storage-targets/:id/test', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true, message: "Connected to local path '/tmp'" }),
    } as Response)

    await testConnection(1)

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe('/api/storage-targets/1/test')
    expect(init?.method).toBe('POST')
  })

  it('returns { success: true, message } on 200', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ success: true, message: "Connected to local path '/tmp'" }),
    } as Response)

    const result = await testConnection(1)

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.message).toBe("Connected to local path '/tmp'")
    }
  })

  it('returns { success: false, error } on 200 with success: false', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: false,
          error: "Local: path '/nonexistent' does not exist",
        }),
    } as Response)

    const result = await testConnection(1)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe("Local: path '/nonexistent' does not exist")
    }
  })

  it('returns { success: false, error } on failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ message: 'Storage target not found' }),
    } as Response)

    const result = await testConnection(999)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Storage target not found')
    }
  })

  it('handles AbortError', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new DOMException('The operation was aborted', 'AbortError'),
    )

    const result = await testConnection(1)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Request was cancelled')
    }
  })

  it('handles network failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'))

    const result = await testConnection(1)

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe('Network error')
    }
  })
})
