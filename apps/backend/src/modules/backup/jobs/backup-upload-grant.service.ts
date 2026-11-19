import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../../../config/index.js'
import { AppError } from '../../../utils/app-error.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { buildJobFilePrefix, validateFileName } from './backup-jobs.domain.js'
import { markInProgress } from './backup-jobs-lifecycle.service.js'
import type { UploadUrlRequestInput } from './backup-jobs.schemas.js'
import { getJobById, sweepExpiredJobs } from './backup-jobs.store.js'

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

  sweepExpiredJobs(projectId)

  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if (job.project_id !== projectId) {
    throw new AppError('Backup job does not belong to this project', 403)
  }
  if (job.status !== 'triggered' && job.status !== 'in_progress') {
    throw new AppError(`Cannot issue upload URL for job in '${job.status}' state`, 409)
  }

  const target = getStorageTargetWithSecrets(job.storage_target_id)
  if (target.status !== 'active') {
    throw new AppError('Storage target is not active', 403)
  }
  if (target.type !== 's3') {
    throw new AppError(
      'Upload URL endpoint is only supported for s3 storage targets; use PUT /api/backup-jobs/:id/upload for local targets',
      400,
    )
  }

  const activeJob = job.status === 'triggered' ? markInProgress(jobId, projectId, target.id) : job

  const leaseExpiresAt = (activeJob as { lease_expires_at?: string | null }).lease_expires_at
  if (!leaseExpiresAt) {
    throw new AppError('Backup job has no active lease', 409)
  }

  const remainingLeaseSeconds = Math.floor((Date.parse(leaseExpiresAt) - Date.now()) / 1000)
  if (remainingLeaseSeconds <= 0) {
    throw new AppError('Backup job lease has expired', 409)
  }

  const ttlSeconds = Math.min(config.backupPresignedUrlTtlSeconds, remainingLeaseSeconds)
  const prefix = buildJobFilePrefix(projectId, jobId)
  const relativeFilePath = `${prefix}${fileName}`
  const basePath = (target.s3_path ?? '').replace(/^\/+|\/+$/g, '')
  const objectKey = basePath ? `${basePath}/${relativeFilePath}` : relativeFilePath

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

  const client = new S3Client({
    region: target.s3_region || 'us-east-1',
    endpoint: target.s3_endpoint || undefined,
    forcePathStyle: true,
    credentials: {
      accessKeyId: target.s3_access_key!,
      secretAccessKey: target.s3_secret_key!,
    },
  })

  const command = new PutObjectCommand({
    Bucket: target.s3_bucket!,
    Key: objectKey,
    ...(input.content_type ? { ContentType: input.content_type } : {}),
    ...(input.content_length !== undefined ? { ContentLength: input.content_length } : {}),
    ...(checksumBase64 ? { ChecksumSHA256: checksumBase64 } : {}),
  })

  try {
    const uploadUrl = await getSignedUrl(client, command, { expiresIn: ttlSeconds })
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString()

    return {
      upload_url: uploadUrl,
      method: 'PUT',
      file_path: relativeFilePath,
      expires_at: expiresAt,
      required_headers: requiredHeaders,
    }
  } finally {
    client.destroy()
  }
}
