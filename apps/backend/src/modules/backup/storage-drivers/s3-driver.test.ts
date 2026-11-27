import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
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

    it('requests ChecksumMode ENABLED on HeadObject and converts base64 ChecksumSHA256 to lowercase hex without GetObject', async () => {
      const hexDigest = 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'
      const base64Digest = Buffer.from(hexDigest, 'hex').toString('base64')
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
        ContentLength: 11,
        ChecksumSHA256: base64Digest,
      } as never)

      const driver = new S3StorageDriver(baseTarget)
      const stats = await driver.stat('backups/db.tar.gz', { computeSha256: true })

      expect(sendSpy).toHaveBeenCalledTimes(1)
      expect(sendSpy.mock.calls[0][0].input).toMatchObject({
        Bucket: 'test-bucket',
        Key: 'backups/db.tar.gz',
        ChecksumMode: 'ENABLED',
      })
      expect(stats).toEqual({ size: 11, sha256: hexDigest })
    })

    it('falls back to streaming GetObject and hashing SHA-256 when ChecksumSHA256 is absent', async () => {
      const payload = 'hello world'
      const expectedHex = 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'
      const sendSpy = vi
        .spyOn(S3Client.prototype, 'send')
        .mockResolvedValueOnce({ ContentLength: payload.length } as never)
        .mockResolvedValueOnce({ Body: Readable.from([payload]) } as never)

      const driver = new S3StorageDriver(baseTarget)
      const stats = await driver.stat('backups/db.tar.gz', { computeSha256: true })

      expect(sendSpy).toHaveBeenCalledTimes(2)
      expect(stats).toEqual({ size: payload.length, sha256: expectedHex })
    })

    it('returns normalized etag alongside size from HeadObject and never invokes GetObject when computeSha256 is false', async () => {
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
        ContentLength: 10485760,
        ETag: '"abc123def456-2"',
      } as never)

      const driver = new S3StorageDriver(baseTarget)
      const stats = await driver.stat('backups/db.tar.gz', { computeSha256: false })

      expect(sendSpy).toHaveBeenCalledTimes(1)
      expect(sendSpy.mock.calls[0][0]).toBeInstanceOf(HeadObjectCommand)
      expect(stats).toEqual({ size: 10485760, etag: 'abc123def456-2' })
    })

    it('strips leading and trailing slashes from s3_path to match upload object keys', async () => {
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
        ContentLength: 512,
      } as never)

      const driver = new S3StorageDriver({ ...baseTarget, s3_path: '/backups/' })
      await driver.stat('1/bk_1/db.tar.gz')

      expect(sendSpy.mock.calls[0][0].input).toMatchObject({
        Bucket: 'test-bucket',
        Key: 'backups/1/bk_1/db.tar.gz',
      })
    })

    it('treats slash-only s3_path as root prefix', async () => {
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
        ContentLength: 512,
      } as never)

      const driver = new S3StorageDriver({ ...baseTarget, s3_path: '/' })
      await driver.stat('1/bk_1/db.tar.gz')

      expect(sendSpy.mock.calls[0][0].input).toMatchObject({
        Bucket: 'test-bucket',
        Key: '1/bk_1/db.tar.gz',
      })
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

    it('strips leading slash from s3_path when opening stream', async () => {
      const mockStream = Readable.from(['data'])
      const sendSpy = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
        Body: mockStream,
        ContentType: 'application/gzip',
        ContentLength: 4,
      } as never)

      const driver = new S3StorageDriver({ ...baseTarget, s3_path: '/backups' })
      await driver.openStream('1/bk_1/db.tar.gz')

      expect(sendSpy.mock.calls[0][0].input).toMatchObject({
        Bucket: 'test-bucket',
        Key: 'backups/1/bk_1/db.tar.gz',
      })
      mockStream.destroy()
    })

    it('throws 404 AppError for NoSuchKey but does not misclassify NoSuchBucket as 404', async () => {
      const noSuchKey = Object.assign(new Error('NoSuchKey'), {
        name: 'NoSuchKey',
        $metadata: { httpStatusCode: 404 },
      })
      vi.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(noSuchKey)

      const driver = new S3StorageDriver(baseTarget)
      await expect(driver.openStream('missing.tar.gz')).rejects.toMatchObject({
        statusCode: 404,
      })

      const noSuchBucket = Object.assign(new Error('NoSuchBucket'), {
        name: 'NoSuchBucket',
        $metadata: { httpStatusCode: 404 },
      })
      vi.spyOn(S3Client.prototype, 'send').mockRejectedValueOnce(noSuchBucket)

      await expect(driver.openStream('missing.tar.gz')).rejects.toBe(noSuchBucket)
    })
  })

  describe('presignPutObject()', () => {
    it('signs a PUT URL using s3_public_endpoint when configured and destroys client', async () => {
      const destroySpy = vi.spyOn(S3Client.prototype, 'destroy')
      const driver = new S3StorageDriver({
        ...baseTarget,
        s3_public_endpoint: 'https://s3-public.example.com',
      })

      const url = await driver.presignPutObject('1/bk_1/db.tar.gz', 300, {
        contentType: 'application/gzip',
        contentLength: 1024,
      })

      expect(url).toMatch(/^https:\/\/s3-public\.example\.com\/test-bucket\/1\/bk_1\/db\.tar\.gz\?/)
      expect(destroySpy).toHaveBeenCalled()
    })
  })

  describe('multipart operations', () => {
    it('creates and aborts multipart uploads, treating NoSuchUpload on abort as idempotent', async () => {
      const sendSpy = vi
        .spyOn(S3Client.prototype, 'send')
        .mockResolvedValueOnce({ UploadId: 'upload-123' } as never)
        .mockRejectedValueOnce(Object.assign(new Error('NoSuchUpload'), { name: 'NoSuchUpload' }))

      const driver = new S3StorageDriver(baseTarget)
      const uploadId = await driver.createMultipartUpload('1/bk_1/db.tar.gz', 'application/gzip')
      expect(uploadId).toBe('upload-123')
      expect(sendSpy.mock.calls[0][0]).toBeInstanceOf(CreateMultipartUploadCommand)

      await expect(
        driver.abortMultipartUpload('1/bk_1/db.tar.gz', uploadId),
      ).resolves.toBeUndefined()
      expect(sendSpy.mock.calls[1][0]).toBeInstanceOf(AbortMultipartUploadCommand)
    })

    it('presigns upload parts against s3_public_endpoint', async () => {
      const driver = new S3StorageDriver({
        ...baseTarget,
        s3_public_endpoint: 'https://s3-public.example.com',
      })

      const parts = await driver.presignUploadParts('1/bk_1/db.tar.gz', 'up-1', [1, 2], 600)
      expect(parts).toHaveLength(2)
      expect(parts[0]).toMatchObject({ part_number: 1, method: 'PUT' })
      expect(parts[0].upload_url).toContain('https://s3-public.example.com/')
      expect(parts[1]).toMatchObject({ part_number: 2, method: 'PUT' })
      expect(parts[1].upload_url).toContain('partNumber=2')
    })

    it('completes and heads multipart upload, classifying NoSuchBucket on HeadObject as non-409', async () => {
      const sendSpy = vi
        .spyOn(S3Client.prototype, 'send')
        .mockResolvedValueOnce({ ETag: '"part-etag-1"' } as never)
        .mockResolvedValueOnce({ ETag: '"part-etag-1"', ContentLength: 4096 } as never)

      const driver = new S3StorageDriver(baseTarget)
      const result = await driver.completeAndHeadMultipartUpload('1/bk_1/db.tar.gz', 'up-1', [
        { PartNumber: 1, ETag: '"e1"' },
      ])
      expect(sendSpy.mock.calls[0][0]).toBeInstanceOf(CompleteMultipartUploadCommand)
      expect(sendSpy.mock.calls[1][0]).toBeInstanceOf(HeadObjectCommand)
      expect(result).toEqual({ etag: 'part-etag-1', bytesUploaded: 4096 })

      const noSuchUpload = Object.assign(new Error('NoSuchUpload'), { name: 'NoSuchUpload' })
      const noSuchBucket = Object.assign(new Error('NoSuchBucket'), {
        name: 'NoSuchBucket',
        $metadata: { httpStatusCode: 404 },
      })
      vi.spyOn(S3Client.prototype, 'send')
        .mockRejectedValueOnce(noSuchUpload)
        .mockRejectedValueOnce(noSuchBucket)

      await expect(
        driver.completeAndHeadMultipartUpload('1/bk_1/db.tar.gz', 'up-1', [
          { PartNumber: 1, ETag: '"e1"' },
        ]),
      ).rejects.toBe(noSuchBucket)
    })
  })
})
