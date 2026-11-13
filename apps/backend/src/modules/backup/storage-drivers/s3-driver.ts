import {
  S3Client,
  HeadBucketCommand,
  HeadObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3'
import { NodeHttpHandler } from '@smithy/node-http-handler'
import { join } from 'node:path'
import type { Readable } from 'node:stream'
import { validateRelativePath } from '../../../utils/path-validator.js'
import { AppError } from '../../../utils/app-error.js'
import type { StorageTargetResponse } from '../storage-targets/storage-targets.schemas.js'
import type { FileStats, FileStreamResult, StorageDriver, TestResult } from './types.js'

export class S3StorageDriver implements StorageDriver {
  constructor(private readonly target: StorageTargetResponse) {}

  private createClient(timeoutMs = 10000, socketTimeoutMs = 30000): S3Client {
    return new S3Client({
      endpoint: this.target.s3_endpoint!,
      region: this.target.s3_region || 'us-east-1',
      credentials: {
        accessKeyId: this.target.s3_access_key || '',
        secretAccessKey: this.target.s3_secret_key || '',
      },
      forcePathStyle: true,
      requestHandler: new NodeHttpHandler({
        connectionTimeout: timeoutMs,
        socketTimeout: socketTimeoutMs,
      }),
    })
  }

  private resolveKey(filePath: string): string {
    validateRelativePath(filePath)
    const basePath = this.target.s3_path || ''
    return basePath ? join(basePath, filePath) : filePath
  }

  async test(): Promise<TestResult> {
    const endpoint = this.target.s3_endpoint
    const bucket = this.target.s3_bucket

    if (!endpoint) {
      return { success: false, error: 'S3: Endpoint is required' }
    }
    if (!bucket) {
      return { success: false, error: 'S3: Bucket is required' }
    }

    const client = this.createClient(10000, 10000)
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

  async stat(filePath: string): Promise<FileStats> {
    if (!this.target.s3_bucket) {
      throw new AppError('S3 bucket is not configured', 400)
    }
    const key = this.resolveKey(filePath)
    const client = this.createClient()
    try {
      const response = await client.send(
        new HeadObjectCommand({
          Bucket: this.target.s3_bucket,
          Key: key,
        }),
      )
      return { size: response.ContentLength ?? 0 }
    } finally {
      client.destroy()
    }
  }

  async openStream(filePath: string): Promise<FileStreamResult> {
    if (!this.target.s3_bucket) {
      throw new AppError('S3 bucket is not configured', 400)
    }
    const key = this.resolveKey(filePath)
    const client = this.createClient()
    try {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: this.target.s3_bucket,
          Key: key,
        }),
      )
      const stream = response.Body as Readable
      // Destroy client when stream ends or fails to prevent socket leaks
      stream.on('close', () => client.destroy())
      stream.on('error', () => client.destroy())

      return {
        stream,
        contentType: response.ContentType || 'application/octet-stream',
        contentLength: response.ContentLength ?? undefined,
      }
    } catch (err) {
      client.destroy()
      throw err
    }
  }
}
