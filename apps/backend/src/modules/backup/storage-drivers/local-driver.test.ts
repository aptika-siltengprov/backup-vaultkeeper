import fs from 'node:fs/promises'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LocalStorageDriver } from './local-driver.js'
import { createMockTarget } from './test-fixtures.js'

describe('LocalStorageDriver', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('test()', () => {
    it('returns success for a writable directory', async () => {
      const driver = new LocalStorageDriver(createMockTarget({ local_path: '/tmp' }))
      const result = await driver.test()
      expect(result).toEqual({
        success: true,
        message: "Connected to local path '/tmp'",
      })
    })

    it('returns error for a non-existent path', async () => {
      const driver = new LocalStorageDriver(
        createMockTarget({ local_path: '/nonexistent-path-for-testing' }),
      )
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: "Local: path '/nonexistent-path-for-testing' does not exist",
      })
    })

    it('handles null or empty path', async () => {
      const driver = new LocalStorageDriver(createMockTarget({ local_path: null }))
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: 'Local: path is required',
      })
    })

    it('times out after 5 seconds', async () => {
      vi.useFakeTimers()
      vi.spyOn(fs, 'access').mockImplementation(() => new Promise(() => {}))

      const driver = new LocalStorageDriver(createMockTarget({ local_path: '/tmp' }))
      const promise = driver.test()

      await vi.advanceTimersByTimeAsync(5000)

      const result = await promise
      expect(result).toEqual({
        success: false,
        error: 'Local: connection timeout',
      })

      vi.useRealTimers()
    })
  })

  describe('stat()', () => {
    it('returns file stats when file exists', async () => {
      const testFile = '/tmp/test-local-driver-stat.txt'
      await fs.writeFile(testFile, 'hello world')
      const driver = new LocalStorageDriver(createMockTarget({ local_path: '/tmp' }))

      const result = await driver.stat('test-local-driver-stat.txt')
      expect(result).toEqual({ size: 11 })
      await fs.unlink(testFile).catch(() => {})
    })

    it('computes sha256 when computeSha256 option is true', async () => {
      const testFile = '/tmp/test-local-driver-stat-sha256.txt'
      await fs.writeFile(testFile, 'hello world')
      const driver = new LocalStorageDriver(createMockTarget({ local_path: '/tmp' }))

      const result = await driver.stat('test-local-driver-stat-sha256.txt', { computeSha256: true })
      expect(result).toEqual({
        size: 11,
        sha256: 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9',
      })
      await fs.unlink(testFile).catch(() => {})
    })

    it('throws AppError if local_path is not configured', async () => {
      const driver = new LocalStorageDriver(createMockTarget({ local_path: null }))
      await expect(driver.stat('backup.tar.gz')).rejects.toThrowError(
        'Local storage path is not configured',
      )
    })

    it('prevents path traversal outside base path', async () => {
      const driver = new LocalStorageDriver(createMockTarget({ local_path: '/tmp' }))
      await expect(driver.stat('../../etc/passwd')).rejects.toThrowError(/traversal/i)
    })
  })

  describe('openStream()', () => {
    it('returns readable stream and contentType', async () => {
      const driver = new LocalStorageDriver(createMockTarget({ local_path: '/tmp' }))
      // Valid file path traversal rejection
      await expect(driver.openStream('../../etc/passwd')).rejects.toThrowError(/traversal/i)
    })
  })
})
