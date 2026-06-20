import { describe, expect, it, vi, beforeEach } from 'vitest'
import { S3Client } from '@aws-sdk/client-s3'
import type { StorageTargetResponse } from '../../types/index.js'
import { testS3Connection } from './s3-tester.js'

describe('testS3Connection', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  const baseTarget: StorageTargetResponse = {
    id: 1,
    name: 'Test S3',
    type: 's3',
    status: 'active',
    description: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
    s3_endpoint: 'http://127.0.0.1:54321', // Unused port to trigger connection refused
    s3_region: 'us-east-1',
    s3_bucket: 'test-bucket',
    s3_access_key: 'test-access-key',
    s3_secret_key: 'test-secret-key',
    s3_path: null,
    local_path: null,
    sftp_host: null,
    sftp_port: null,
    sftp_username: null,
    sftp_private_key: null,
    sftp_password: null,
    sftp_path: null,
  }

  it('returns success: false when S3 connection is refused', async () => {
    const result = await testS3Connection(baseTarget)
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

    const result = await testS3Connection(baseTarget)
    expect(result).toEqual({
      success: false,
      error: "S3: Bucket 'test-bucket' not found",
    })
  })

  it('returns success: false when access is forbidden (403/Forbidden)', async () => {
    const forbiddenError = new Error('Access Denied')
    forbiddenError.name = 'Forbidden'
    vi.spyOn(S3Client.prototype, 'send').mockRejectedValue(forbiddenError)

    const result = await testS3Connection(baseTarget)
    expect(result).toEqual({
      success: false,
      error: 'S3: Access denied (invalid credentials or bucket permissions)',
    })
  })

  it('returns success: true when connection succeeds', async () => {
    vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as any)

    const result = await testS3Connection(baseTarget)
    expect(result).toEqual({
      success: true,
      message: "Connected to S3 bucket 'test-bucket'",
    })
  })

  it('returns error when endpoint is missing', async () => {
    const targetWithoutEndpoint = { ...baseTarget, s3_endpoint: null }
    const result = await testS3Connection(targetWithoutEndpoint)
    expect(result).toEqual({
      success: false,
      error: 'S3: Endpoint is required',
    })
  })

  it('returns error when bucket is missing', async () => {
    const targetWithoutBucket = { ...baseTarget, s3_bucket: null }
    const result = await testS3Connection(targetWithoutBucket)
    expect(result).toEqual({
      success: false,
      error: 'S3: Bucket is required',
    })
  })
})
