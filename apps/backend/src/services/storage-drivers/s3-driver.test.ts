import { describe, expect, it, vi, beforeEach } from 'vitest'
import { S3Client } from '@aws-sdk/client-s3'
import { S3StorageDriver } from './s3-driver.js'
import { createMockTarget } from './test-fixtures.js'
import { Readable } from 'node:stream'

describe('S3StorageDriver', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  const baseTarget = createMockTarget({
    name: 'Test S3',
    type: 's3',
    s3_endpoint: 'http://127.0.0.1:54321',
    s3_region: 'us-east-1',
    s3_bucket: 'test-bucket',
    s3_access_key: 'test-access-key',
    s3_secret_key: 'test-secret-key',
  })

  describe('test()', () => {
    it('returns success: false when S3 connection is refused', async () => {
      const driver = new S3StorageDriver(baseTarget)
      const result = await driver.test()
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error).toContain('S3: ')
        expect(result.error).toMatch(/refused|connect|fetch|network/i)
      }
    })

    it('returns success: false when bucket is not found (404/NotFound)', async () => {
      const notFoundError = new Error('The specified bucket does not exist')
      notFoundError.name = 'NotFound'
      vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(notFoundError)

      const driver = new S3StorageDriver(baseTarget)
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: "S3: Bucket 'test-bucket' not found",
      })
    })

    it('returns success: false when access is forbidden (403/Forbidden)', async () => {
      const forbiddenError = new Error('Access Denied')
      forbiddenError.name = 'Forbidden'
      vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(forbiddenError)

      const driver = new S3StorageDriver(baseTarget)
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: 'S3: Access denied (invalid credentials or bucket permissions)',
      })
    })

    it('returns success: true when connection succeeds', async () => {
      vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as any)

      const driver = new S3StorageDriver(baseTarget)
      const result = await driver.test()
      expect(result).toEqual({
        success: true,
        message: "Connected to S3 bucket 'test-bucket'",
      })
    })

    it('returns error when endpoint is missing', async () => {
      const driver = new S3StorageDriver({ ...baseTarget, s3_endpoint: null })
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: 'S3: Endpoint is required',
      })
    })

    it('returns error when bucket is missing', async () => {
      const driver = new S3StorageDriver({ ...baseTarget, s3_bucket: null })
      const result = await driver.test()
      expect(result).toEqual({
        success: false,
        error: 'S3: Bucket is required',
      })
    })

    it('calls client.destroy() even if connection test throws', async () => {
      const destroySpy = vi.spyOn(S3Client.prototype, 'destroy')
      vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(new Error('Network error'))

      const driver = new S3StorageDriver(baseTarget)
      await driver.test()
      expect(destroySpy).toHaveBeenCalled()
    })
  })

  describe('stat()', () => {
    it('returns size and destroys client', async () => {
      const destroySpy = vi.spyOn(S3Client.prototype, 'destroy')
      vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({ ContentLength: 2048 } as any)

      const driver = new S3StorageDriver(baseTarget)
      const stats = await driver.stat('backups/db.tar.gz')

      expect(stats).toEqual({ size: 2048 })
      expect(destroySpy).toHaveBeenCalled()
    })

    it('destroys client if send fails', async () => {
      const destroySpy = vi.spyOn(S3Client.prototype, 'destroy')
      vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(new Error('Not found'))

      const driver = new S3StorageDriver(baseTarget)
      await expect(driver.stat('missing.tar.gz')).rejects.toThrow('Not found')
      expect(destroySpy).toHaveBeenCalled()
    })

    it('rejects path traversal', async () => {
      const driver = new S3StorageDriver(baseTarget)
      await expect(driver.stat('../../etc/passwd')).rejects.toThrowError(/traversal/i)
    })
  })

  describe('openStream()', () => {
    it('returns stream and destroys client on close', async () => {
      const destroySpy = vi.spyOn(S3Client.prototype, 'destroy')
      const mockStream = Readable.from(['data'])
      vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
        Body: mockStream,
        ContentType: 'application/gzip',
        ContentLength: 4,
      } as any)

      const driver = new S3StorageDriver(baseTarget)
      const result = await driver.openStream('backups/db.tar.gz')

      expect(result.contentType).toBe('application/gzip')
      expect(result.contentLength).toBe(4)
      expect(result.stream).toBe(mockStream)

      const closePromise = new Promise((resolve) => mockStream.on('close', resolve))
      mockStream.destroy()
      await closePromise
      expect(destroySpy).toHaveBeenCalled()
    })
  })
})
