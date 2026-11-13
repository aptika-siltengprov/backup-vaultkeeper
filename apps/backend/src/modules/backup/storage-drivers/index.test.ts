import { describe, expect, it, vi, beforeEach } from 'vitest'
import { getStorageDriver, testConnection } from './index.js'
import { LocalStorageDriver } from './local-driver.js'
import { S3StorageDriver } from './s3-driver.js'
import { SftpStorageDriver } from './sftp-driver.js'
import { createMockTarget } from './test-fixtures.js'

describe('storage-drivers/index', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns LocalStorageDriver for type local', () => {
    const driver = getStorageDriver(createMockTarget({ type: 'local', local_path: '/tmp' }))
    expect(driver).toBeInstanceOf(LocalStorageDriver)
  })

  it('returns S3StorageDriver for type s3', () => {
    const driver = getStorageDriver(createMockTarget({ type: 's3', s3_bucket: 'b' }))
    expect(driver).toBeInstanceOf(S3StorageDriver)
  })

  it('returns SftpStorageDriver for type sftp', () => {
    const driver = getStorageDriver(createMockTarget({ type: 'sftp', sftp_host: 'localhost' }))
    expect(driver).toBeInstanceOf(SftpStorageDriver)
  })

  it('throws AppError for unsupported target type', () => {
    expect(() => getStorageDriver(createMockTarget({ type: 'gcs' as any }))).toThrow(
      'Unsupported target type: gcs',
    )
  })

  describe('testConnection', () => {
    it('delegates to driver.test()', async () => {
      const target = createMockTarget({ type: 'local', local_path: '/tmp' })
      const result = await testConnection(target)
      expect(result.success).toBe(true)
    })

    it('catches driver instantiation error and returns failure', async () => {
      const target = createMockTarget({ type: 'unknown' as any })
      const result = await testConnection(target)
      expect(result.success).toBe(false)
      expect(result).toHaveProperty('error')
    })
  })
})
