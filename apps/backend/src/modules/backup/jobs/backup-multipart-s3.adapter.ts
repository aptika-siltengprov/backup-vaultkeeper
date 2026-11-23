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

export function normalizeEtag(raw: string | undefined): string {
  return (raw ?? '').replace(/^"+|"+$/g, '')
}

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

export async function completeAndHeadS3MultipartUpload(
  target: StorageTargetWithSecrets,
  objectKey: string,
  s3UploadId: string,
  parts: Array<{ PartNumber: number; ETag: string }>,
): Promise<{ etag: string; bytesUploaded: number }> {
  return withS3Client(target, async (client) => {
    const completeRes = await client.send(
      new CompleteMultipartUploadCommand({
        Bucket: target.s3_bucket!,
        Key: objectKey,
        UploadId: s3UploadId,
        MultipartUpload: { Parts: parts },
      }),
    )

    const headRes = await client.send(
      new HeadObjectCommand({
        Bucket: target.s3_bucket!,
        Key: objectKey,
      }),
    )

    return {
      etag: normalizeEtag(headRes.ETag ?? completeRes.ETag),
      bytesUploaded: headRes.ContentLength ?? 0,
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
