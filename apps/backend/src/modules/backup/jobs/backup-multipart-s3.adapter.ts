import {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { AppError } from '../../../utils/app-error.js'
import { normalizeEtag } from '../storage-drivers/s3-driver.js'
import type { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'

export type StorageTargetWithSecrets = ReturnType<typeof getStorageTargetWithSecrets>

function createS3Client(target: StorageTargetWithSecrets): S3Client {
  return new S3Client({
    region: target.s3_region || 'us-east-1',
    endpoint: target.s3_endpoint || undefined,
    forcePathStyle: true,
    credentials: {
      accessKeyId: target.s3_access_key!,
      secretAccessKey: target.s3_secret_key!,
    },
  })
}

export async function withS3Client<T>(
  target: StorageTargetWithSecrets,
  fn: (client: S3Client) => Promise<T>,
): Promise<T> {
  const client = createS3Client(target)
  try {
    return await fn(client)
  } finally {
    client.destroy()
  }
}

export { normalizeEtag }

export async function createS3MultipartUpload(
  target: StorageTargetWithSecrets,
  objectKey: string,
  contentType?: string,
): Promise<string> {
  const s3UploadId = await withS3Client(target, async (client) => {
    const response = await client.send(
      new CreateMultipartUploadCommand({
        Bucket: target.s3_bucket!,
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

export async function presignS3UploadParts(
  target: StorageTargetWithSecrets,
  objectKey: string,
  s3UploadId: string,
  partNumbers: number[],
  ttlSeconds: number,
): Promise<Array<{ part_number: number; upload_url: string; method: 'PUT' }>> {
  return withS3Client(target, (client) =>
    Promise.all(
      partNumbers.map(async (partNumber) => {
        const command = new UploadPartCommand({
          Bucket: target.s3_bucket!,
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
  )
}

function getS3ErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined
  const record = err as { name?: unknown; Code?: unknown }
  if (typeof record.name === 'string') return record.name
  if (typeof record.Code === 'string') return record.Code
  return undefined
}

function isS3NotFoundError(err: unknown): boolean {
  const code = getS3ErrorCode(err)
  if (code === 'NotFound' || code === 'NoSuchKey') return true
  if (err && typeof err === 'object') {
    const meta = (err as { $metadata?: { httpStatusCode?: unknown } }).$metadata
    if (meta?.httpStatusCode === 404) return true
  }
  return false
}

const S3_COMPLETE_CLIENT_ERROR_CODES = new Set([
  'EntityTooSmall',
  'InvalidPart',
  'InvalidPartOrder',
  'MalformedXML',
])

export async function completeAndHeadS3MultipartUpload(
  target: StorageTargetWithSecrets,
  objectKey: string,
  s3UploadId: string,
  parts: Array<{ PartNumber: number; ETag: string }>,
): Promise<{ etag: string; bytesUploaded: number }> {
  return withS3Client(target, async (client) => {
    let completeEtag: string | undefined
    let noSuchUpload = false
    try {
      const completeRes = await client.send(
        new CompleteMultipartUploadCommand({
          Bucket: target.s3_bucket!,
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
          Bucket: target.s3_bucket!,
          Key: objectKey,
        }),
      )

      return {
        etag: normalizeEtag(headRes.ETag ?? completeEtag),
        bytesUploaded: headRes.ContentLength ?? 0,
      }
    } catch (err) {
      if (noSuchUpload && isS3NotFoundError(err)) {
        throw new AppError('Multipart upload no longer exists on S3', 409)
      }
      throw err
    }
  })
}

export async function abortS3MultipartUpload(
  target: StorageTargetWithSecrets,
  objectKey: string,
  s3UploadId: string,
): Promise<void> {
  await withS3Client(target, (client) =>
    client.send(
      new AbortMultipartUploadCommand({
        Bucket: target.s3_bucket!,
        Key: objectKey,
        UploadId: s3UploadId,
      }),
    ),
  )
}
