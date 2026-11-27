import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { NodeHttpHandler } from '@smithy/node-http-handler'
import { createHash } from 'node:crypto'
import type { Readable } from 'node:stream'
import { AppError } from '../../../utils/app-error.js'
import { validateRelativePath } from '../../../utils/path-validator.js'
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

/** Normalizes an S3 key prefix by trimming whitespace and stripping leading/trailing slashes. */
export function normalizeS3Path(s3Path: string | null | undefined): string | null {
  if (s3Path == null) {
    return null
  }
  const normalized = s3Path.trim().replace(/^\/+|\/+$/g, '')
  return normalized.length > 0 ? normalized : null
}

/** Joins an optional Storage Target s3_path prefix with a job-relative file path. */
export function buildS3ObjectKey(
  s3Path: string | null | undefined,
  relativeFilePath: string,
): string {
  const basePath = normalizeS3Path(s3Path)
  return basePath ? `${basePath}/${relativeFilePath}` : relativeFilePath
}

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

const S3_COMPLETE_CLIENT_ERROR_CODES = new Set([
  'EntityTooSmall',
  'InvalidPart',
  'InvalidPartOrder',
  'MalformedXML',
])

interface S3ErrorShape {
  name?: string
  Code?: string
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

function getS3ErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined
  const record = err as S3ErrorShape
  if (typeof record.name === 'string') return record.name
  if (typeof record.Code === 'string') return record.Code
  return undefined
}

function isDefinitiveS3NotFound(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const shape = err as S3ErrorShape
  const code = getS3ErrorCode(shape)
  if (code === 'NoSuchBucket') {
    return false
  }
  return code === 'NotFound' || code === 'NoSuchKey' || shape.$metadata?.httpStatusCode === 404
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

export interface PresignPutObjectOptions {
  contentType?: string
  contentLength?: number
  checksumSha256Base64?: string
}

export class S3StorageDriver implements StorageDriver {
  constructor(private readonly target: StorageTargetResponse) {}

  private createClient(opts?: {
    timeoutMs?: number
    socketTimeoutMs?: number
    endpointOverride?: string | null
  }): S3Client {
    const timeoutMs = opts?.timeoutMs ?? 10_000
    const socketTimeoutMs = opts?.socketTimeoutMs ?? 30_000
    return new S3Client({
      endpoint: opts?.endpointOverride || this.target.s3_endpoint || undefined,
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

  private async withClient<T>(
    fn: (client: S3Client) => Promise<T>,
    opts?: { timeoutMs?: number; socketTimeoutMs?: number; endpointOverride?: string | null },
  ): Promise<T> {
    const client = this.createClient(opts)
    try {
      return await fn(client)
    } finally {
      client.destroy()
    }
  }

  private resolveKey(filePath: string): string {
    validateRelativePath(filePath)
    return buildS3ObjectKey(this.target.s3_path, filePath)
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

    return this.withClient(
      async (client) => {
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
        }
      },
      { timeoutMs: 10_000, socketTimeoutMs: 10_000 },
    )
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
    return this.withClient(async (client) => {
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
    })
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
      if (isDefinitiveS3NotFound(err)) {
        throw new AppError('Backup file not found in S3', 404)
      }
      throw err
    }
  }

  async presignPutObject(
    objectKey: string,
    ttlSeconds: number,
    options?: PresignPutObjectOptions,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.target.s3_bucket!,
      Key: objectKey,
      ...(options?.contentType ? { ContentType: options.contentType } : {}),
      ...(options?.contentLength !== undefined ? { ContentLength: options.contentLength } : {}),
      ...(options?.checksumSha256Base64 ? { ChecksumSHA256: options.checksumSha256Base64 } : {}),
    })

    return this.withClient((client) => getSignedUrl(client, command, { expiresIn: ttlSeconds }), {
      endpointOverride: this.target.s3_public_endpoint,
    })
  }

  async createMultipartUpload(objectKey: string, contentType?: string): Promise<string> {
    const s3UploadId = await this.withClient(async (client) => {
      const response = await client.send(
        new CreateMultipartUploadCommand({
          Bucket: this.target.s3_bucket!,
          Key: objectKey,
          ...(contentType ? { ContentType: contentType } : {}),
        }),
      )
      return response.UploadId
    })

    if (!s3UploadId) {
      throw new AppError('S3 failed to return an UploadId for multipart upload', 502)
    }
    return s3UploadId
  }

  async presignUploadParts(
    objectKey: string,
    s3UploadId: string,
    partNumbers: number[],
    ttlSeconds: number,
  ): Promise<Array<{ part_number: number; upload_url: string; method: 'PUT' }>> {
    return this.withClient(
      (client) =>
        Promise.all(
          partNumbers.map(async (partNumber) => {
            const command = new UploadPartCommand({
              Bucket: this.target.s3_bucket!,
              Key: objectKey,
              UploadId: s3UploadId,
              PartNumber: partNumber,
            })
            const uploadUrl = await getSignedUrl(client, command, { expiresIn: ttlSeconds })
            return {
              part_number: partNumber,
              upload_url: uploadUrl,
              method: 'PUT' as const,
            }
          }),
        ),
      { endpointOverride: this.target.s3_public_endpoint },
    )
  }

  async completeAndHeadMultipartUpload(
    objectKey: string,
    s3UploadId: string,
    parts: Array<{ PartNumber: number; ETag: string }>,
  ): Promise<{ etag: string; bytesUploaded: number }> {
    return this.withClient(async (client) => {
      let completeEtag: string | undefined
      let noSuchUpload = false
      try {
        const completeRes = await client.send(
          new CompleteMultipartUploadCommand({
            Bucket: this.target.s3_bucket!,
            Key: objectKey,
            UploadId: s3UploadId,
            MultipartUpload: { Parts: parts },
          }),
        )
        completeEtag = completeRes.ETag
      } catch (err) {
        const code = getS3ErrorCode(err)
        if (code && S3_COMPLETE_CLIENT_ERROR_CODES.has(code)) {
          const message = err instanceof Error ? err.message : `Invalid multipart upload (${code})`
          throw new AppError(message, 400)
        }
        if (code !== 'NoSuchUpload') {
          throw err
        }
        noSuchUpload = true
      }

      try {
        const headRes = await client.send(
          new HeadObjectCommand({
            Bucket: this.target.s3_bucket!,
            Key: objectKey,
          }),
        )

        return {
          etag: normalizeEtag(headRes.ETag ?? completeEtag),
          bytesUploaded: headRes.ContentLength ?? 0,
        }
      } catch (err) {
        if (noSuchUpload && isDefinitiveS3NotFound(err)) {
          throw new AppError('Multipart upload no longer exists on S3', 409)
        }
        throw err
      }
    })
  }

  async abortMultipartUpload(objectKey: string, s3UploadId: string): Promise<void> {
    try {
      await this.withClient((client) =>
        client.send(
          new AbortMultipartUploadCommand({
            Bucket: this.target.s3_bucket!,
            Key: objectKey,
            UploadId: s3UploadId,
          }),
        ),
      )
    } catch (err) {
      if (getS3ErrorCode(err) === 'NoSuchUpload') {
        return
      }
      throw err
    }
  }
}
