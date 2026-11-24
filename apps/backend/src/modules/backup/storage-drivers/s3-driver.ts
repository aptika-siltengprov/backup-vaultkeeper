import {
  S3Client,
  HeadBucketCommand,
  HeadObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3'
import { NodeHttpHandler } from '@smithy/node-http-handler'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import type { Readable } from 'node:stream'
import { validateRelativePath } from '../../../utils/path-validator.js'
import { AppError } from '../../../utils/app-error.js'
import type { StorageTargetResponse } from '../storage-targets/storage-targets.schemas.js'
import {
  StorageArtifactNotFoundError,
  StorageInfrastructureError,
  type FileStats,
  type FileStreamResult,
  type StatOptions,
  type StorageDriver,
  type TestResult,
} from './types.js'

export function normalizeEtag(raw: string | undefined): string {
  return (raw ?? '').replace(/^"+|"+$/g, '')
}

const MAX_STAT_ATTEMPTS = 3
const STAT_RETRY_DELAYS_MS = [50, 150]

const RETRYABLE_S3_ERROR_NAMES = new Set([
  'SlowDown',
  'RequestTimeout',
  'RequestTimeoutException',
  'ThrottlingException',
  'InternalError',
  'ServiceUnavailable',
  'TimeoutError',
  'NetworkingError',
])

const RETRYABLE_NETWORK_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
])

const NON_RETRYABLE_S3_ERROR_NAMES = new Set(['NoSuchBucket', 'Forbidden', 'AccessDenied'])

interface S3ErrorShape {
  name?: string
  code?: string
  message?: string
  $metadata?: { httpStatusCode?: number }
  cause?: { code?: string; name?: string }
}

class GetObjectStreamError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
    this.name = 'GetObjectStreamError'
  }
}

function isDefinitiveS3NotFound(err: S3ErrorShape): boolean {
  if (err.name === 'NoSuchBucket') {
    return false
  }
  return (
    err.name === 'NotFound' || err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404
  )
}

function isNonRetryableS3Error(err: S3ErrorShape): boolean {
  const status = err.$metadata?.httpStatusCode
  if (err.name && NON_RETRYABLE_S3_ERROR_NAMES.has(err.name)) {
    return true
  }
  return status === 400 || status === 403
}

function isTransientS3Error(err: unknown): boolean {
  if (err instanceof GetObjectStreamError) {
    return true
  }
  const shape = err as S3ErrorShape
  if (isDefinitiveS3NotFound(shape) || isNonRetryableS3Error(shape)) {
    return false
  }
  const status = shape.$metadata?.httpStatusCode
  if (status !== undefined && (status >= 500 || status === 429)) {
    return true
  }
  if (shape.name && RETRYABLE_S3_ERROR_NAMES.has(shape.name)) {
    return true
  }
  const code = shape.code ?? shape.cause?.code
  return Boolean(code && RETRYABLE_NETWORK_CODES.has(code))
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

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

  private async statOnce(
    client: S3Client,
    bucket: string,
    key: string,
    options?: StatOptions,
  ): Promise<FileStats> {
    const response = await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
        ChecksumMode: 'ENABLED',
      }),
    )
    const size = response.ContentLength ?? 0
    const rawEtag = normalizeEtag(response.ETag)
    const etag = rawEtag ? rawEtag : undefined
    const baseStats: FileStats = etag ? { size, etag } : { size }
    if (!options?.computeSha256) {
      return baseStats
    }
    if (response.ChecksumSHA256) {
      const sha256 = Buffer.from(response.ChecksumSHA256, 'base64').toString('hex').toLowerCase()
      return { ...baseStats, sha256 }
    }
    const getResponse = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    )
    const stream = getResponse.Body as Readable
    const sha256 = await new Promise<string>((resolve, reject) => {
      const hash = createHash('sha256')
      stream.on('data', (chunk: Buffer | string) => hash.update(chunk))
      stream.on('end', () => resolve(hash.digest('hex')))
      stream.on('error', (streamErr) => reject(new GetObjectStreamError(streamErr)))
    })
    return { ...baseStats, sha256 }
  }

  async stat(filePath: string, options?: StatOptions): Promise<FileStats> {
    const bucket = this.target.s3_bucket
    if (!bucket) {
      throw new AppError('S3 bucket is not configured', 400)
    }
    const key = this.resolveKey(filePath)
    const client = this.createClient()
    try {
      for (let attempt = 1; attempt <= MAX_STAT_ATTEMPTS; attempt++) {
        try {
          return await this.statOnce(client, bucket, key, options)
        } catch (err: unknown) {
          if (err instanceof AppError) {
            throw err
          }
          const shape = err as S3ErrorShape
          if (isDefinitiveS3NotFound(shape)) {
            throw new StorageArtifactNotFoundError(shape.message || 'S3 object not found', {
              cause: err,
            })
          }
          if (attempt < MAX_STAT_ATTEMPTS && isTransientS3Error(err)) {
            await sleep(STAT_RETRY_DELAYS_MS[attempt - 1] ?? 150)
            continue
          }
          const underlying = err instanceof GetObjectStreamError ? err.cause : err
          const message = underlying instanceof Error ? underlying.message : String(underlying)
          throw new StorageInfrastructureError(message, { cause: underlying })
        }
      }
      throw new StorageInfrastructureError('S3 stat failed after maximum retry attempts')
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
      const record =
        err && typeof err === 'object'
          ? (err as { name?: unknown; Code?: unknown; $metadata?: { httpStatusCode?: unknown } })
          : undefined
      const code =
        typeof record?.name === 'string'
          ? record.name
          : typeof record?.Code === 'string'
            ? record.Code
            : undefined
      if (
        code === 'NoSuchKey' ||
        code === 'NotFound' ||
        record?.$metadata?.httpStatusCode === 404
      ) {
        throw new AppError('Backup file not found in S3', 404)
      }
      throw err
    }
  }
}
