import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3'
import { NodeHttpHandler } from '@smithy/node-http-handler'
import type { StorageTargetResponse } from '../../types/index.js'
import type { TestResult } from './index.js'

export async function testS3Connection(target: StorageTargetResponse): Promise<TestResult> {
  const endpoint = target.s3_endpoint
  const bucket = target.s3_bucket

  if (!endpoint) {
    return { success: false, error: 'S3: Endpoint is required' }
  }
  if (!bucket) {
    return { success: false, error: 'S3: Bucket is required' }
  }

  const client = new S3Client({
    endpoint: endpoint,
    region: target.s3_region || 'us-east-1',
    credentials: {
      accessKeyId: target.s3_access_key || '',
      secretAccessKey: target.s3_secret_key || '',
    },
    forcePathStyle: true,
    requestHandler: new NodeHttpHandler({
      connectionTimeout: 10000,
      socketTimeout: 10000,
    }),
  })

  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }))
    return { success: true, message: `Connected to S3 bucket '${bucket}'` }
  } catch (err: unknown) {
    const error = err as Error & { name?: string; $metadata?: { httpStatusCode?: number } }
    const errorMessage = error.message || String(err)
    if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
      return { success: false, error: `S3: Bucket '${bucket}' not found` }
    }
    if (error.name === 'Forbidden' || error.$metadata?.httpStatusCode === 403) {
      return {
        success: false,
        error: 'S3: Access denied (invalid credentials or bucket permissions)',
      }
    }
    return { success: false, error: `S3: ${errorMessage}` }
  } finally {
    client.destroy()
  }
}
