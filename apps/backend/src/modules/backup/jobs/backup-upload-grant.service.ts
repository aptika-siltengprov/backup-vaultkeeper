import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../../../config/index.js'
import { buildS3ObjectKey } from '../storage-drivers/s3-key.js'
import { buildJobFilePrefix, validateFileName } from './backup-jobs.domain.js'
import {
  assertActiveLease,
  loadActiveJobForProject,
  markInProgress,
} from './backup-jobs-lifecycle.service.js'
import type { UploadUrlRequestInput } from './backup-jobs.schemas.js'
import { withS3Client } from './backup-multipart-s3.adapter.js'

export interface UploadGrant {
  upload_url: string
  method: 'PUT'
  file_path: string
  expires_at: string
  required_headers: Record<string, string>
}

export async function issueS3UploadGrant(
  jobId: string,
  projectId: number,
  input: UploadUrlRequestInput,
): Promise<UploadGrant> {
  const fileName = validateFileName(input.file_name)
  const { job, target } = loadActiveJobForProject(jobId, projectId, {
    ownershipErrorStatus: 403,
    actionLabel: 'issue upload URL',
    requiredTargetType: 's3',
    nonMatchingTargetMessage:
      'Upload URL endpoint is only supported for s3 storage targets; use PUT /api/backup-jobs/:id/upload for local targets',
  })

  const activeJob = job.status === 'triggered' ? markInProgress(jobId, projectId, target.id) : job
  const remainingLeaseSeconds = assertActiveLease(activeJob)

  const ttlSeconds = Math.min(config.backupPresignedUrlTtlSeconds, remainingLeaseSeconds)
  const relativeFilePath = `${buildJobFilePrefix(projectId, jobId)}${fileName}`
  const objectKey = buildS3ObjectKey(target.s3_path, relativeFilePath)

  const requiredHeaders: Record<string, string> = {}
  const checksumBase64 = input.sha256
    ? Buffer.from(input.sha256, 'hex').toString('base64')
    : undefined

  if (input.content_type) {
    requiredHeaders['Content-Type'] = input.content_type
  }
  if (input.content_length !== undefined) {
    requiredHeaders['Content-Length'] = String(input.content_length)
  }
  if (checksumBase64) {
    requiredHeaders['x-amz-checksum-sha256'] = checksumBase64
  }

  const command = new PutObjectCommand({
    Bucket: target.s3_bucket!,
    Key: objectKey,
    ...(input.content_type ? { ContentType: input.content_type } : {}),
    ...(input.content_length !== undefined ? { ContentLength: input.content_length } : {}),
    ...(checksumBase64 ? { ChecksumSHA256: checksumBase64 } : {}),
  })

  const uploadUrl = await withS3Client(
    target,
    (client) => getSignedUrl(client, command, { expiresIn: ttlSeconds }),
    target.s3_public_endpoint,
  )
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString()

  return {
    upload_url: uploadUrl,
    method: 'PUT',
    file_path: relativeFilePath,
    expires_at: expiresAt,
    required_headers: requiredHeaders,
  }
}
