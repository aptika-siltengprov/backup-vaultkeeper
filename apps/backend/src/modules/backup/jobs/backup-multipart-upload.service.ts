import { randomUUID } from 'node:crypto'
import {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../../../config/index.js'
import { AppError } from '../../../utils/app-error.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'

type StorageTargetWithSecrets = ReturnType<typeof getStorageTargetWithSecrets>
import { buildJobFilePrefix, validateFileName } from './backup-jobs.domain.js'
import { markInProgress } from './backup-jobs-lifecycle.service.js'
import { getJobById, sweepExpiredJobs } from './backup-jobs.store.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import type {
  AbortMultipartUploadResponse,
  CompleteMultipartUploadInput,
  CompleteMultipartUploadResponse,
  InitiateMultipartUploadInput,
  InitiateMultipartUploadResponse,
  MultipartUploadRecord,
  SignMultipartPartsInput,
  SignMultipartPartsResponse,
} from './backup-multipart-upload.schemas.js'
import {
  createMultipartUploadRecord,
  getMultipartUploadById,
  getOpenMultipartUploadForJob,
  markMultipartUploadAborted,
  markMultipartUploadCompleted,
} from './backup-multipart-upload.store.js'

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

function normalizeEtag(raw: string | undefined): string {
  return (raw ?? '').replace(/^"+|"+$/g, '')
}

function loadAndValidateS3Job(
  jobId: string,
  projectId: number,
  actionLabel: string,
): { job: BackupJob; target: StorageTargetWithSecrets } {
  sweepExpiredJobs(projectId)

  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if (job.project_id !== projectId) {
    throw new AppError('Backup job does not belong to this project', 403)
  }
  if (job.status !== 'triggered' && job.status !== 'in_progress') {
    throw new AppError(`Cannot ${actionLabel} for job in '${job.status}' state`, 409)
  }

  const target = getStorageTargetWithSecrets(job.storage_target_id)
  if (target.status !== 'active') {
    throw new AppError('Storage target is not active', 403)
  }
  if (target.type !== 's3') {
    throw new AppError('Multipart uploads are only supported for s3 storage targets', 400)
  }

  return { job, target }
}

function loadUploadForJob(jobId: string, uploadId: string): MultipartUploadRecord {
  const upload = getMultipartUploadById(uploadId)
  if (!upload || upload.backup_job_id !== jobId) {
    throw new AppError('Multipart upload not found', 404)
  }
  return upload
}

function assertActiveLease(job: BackupJob): number {
  const leaseExpiresAt = (job as { lease_expires_at?: string | null }).lease_expires_at
  if (!leaseExpiresAt) {
    throw new AppError('Backup job has no active lease', 409)
  }
  const remainingLeaseSeconds = Math.floor((Date.parse(leaseExpiresAt) - Date.now()) / 1000)
  if (remainingLeaseSeconds <= 0) {
    throw new AppError('Backup job lease has expired', 409)
  }
  return remainingLeaseSeconds
}

export async function initiateMultipartUpload(
  jobId: string,
  projectId: number,
  input: InitiateMultipartUploadInput,
): Promise<{ created: boolean; upload: InitiateMultipartUploadResponse }> {
  const fileName = validateFileName(input.file_name)
  const { job, target } = loadAndValidateS3Job(jobId, projectId, 'initiate multipart upload')

  const activeJob = job.status === 'triggered' ? markInProgress(jobId, projectId, target.id) : job
  assertActiveLease(activeJob)

  const existingOpen = getOpenMultipartUploadForJob(jobId)
  if (existingOpen) {
    if (existingOpen.file_name === fileName) {
      return {
        created: false,
        upload: {
          upload_id: existingOpen.id,
          file_path: existingOpen.file_path,
          status: existingOpen.status,
        },
      }
    }
    throw new AppError(
      `Backup job already has an open multipart upload for '${existingOpen.file_name}'`,
      409,
    )
  }

  const relativeFilePath = `${buildJobFilePrefix(projectId, jobId)}${fileName}`
  const basePath = (target.s3_path ?? '').replace(/^\/+|\/+$/g, '')
  const objectKey = basePath ? `${basePath}/${relativeFilePath}` : relativeFilePath

  const client = createS3Client(target)
  let s3UploadId: string | undefined
  try {
    const response = await client.send(
      new CreateMultipartUploadCommand({
        Bucket: target.s3_bucket!,
        Key: objectKey,
        ...(input.content_type ? { ContentType: input.content_type } : {}),
      }),
    )
    s3UploadId = response.UploadId
  } finally {
    client.destroy()
  }

  if (!s3UploadId) {
    throw new AppError('S3 failed to return an UploadId for multipart upload', 502)
  }

  const record = createMultipartUploadRecord({
    id: randomUUID(),
    backup_job_id: jobId,
    s3_upload_id: s3UploadId,
    file_name: fileName,
    file_path: relativeFilePath,
    object_key: objectKey,
    now: new Date().toISOString(),
  })

  return {
    created: true,
    upload: {
      upload_id: record.id,
      file_path: record.file_path,
      status: record.status,
    },
  }
}

export async function signMultipartUploadParts(
  jobId: string,
  projectId: number,
  uploadId: string,
  input: SignMultipartPartsInput,
): Promise<SignMultipartPartsResponse> {
  const { job, target } = loadAndValidateS3Job(jobId, projectId, 'sign multipart upload parts')
  const upload = loadUploadForJob(jobId, uploadId)

  if (upload.status !== 'open') {
    throw new AppError(`Cannot sign parts for multipart upload in '${upload.status}' state`, 409)
  }

  const remainingLeaseSeconds = assertActiveLease(job)
  const ttlSeconds = Math.min(config.backupPresignedUrlTtlSeconds, remainingLeaseSeconds)

  const client = createS3Client(target)
  try {
    const parts = await Promise.all(
      input.part_numbers.map(async (partNumber) => {
        const command = new UploadPartCommand({
          Bucket: target.s3_bucket!,
          Key: upload.object_key,
          UploadId: upload.s3_upload_id,
          PartNumber: partNumber,
        })
        const uploadUrl = await getSignedUrl(client, command, { expiresIn: ttlSeconds })
        return {
          part_number: partNumber,
          upload_url: uploadUrl,
          method: 'PUT' as const,
        }
      }),
    )

    return {
      upload_id: upload.id,
      expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      parts,
    }
  } finally {
    client.destroy()
  }
}

export async function completeMultipartUpload(
  jobId: string,
  projectId: number,
  uploadId: string,
  input: CompleteMultipartUploadInput,
): Promise<CompleteMultipartUploadResponse> {
  const { job, target } = loadAndValidateS3Job(jobId, projectId, 'complete multipart upload')
  const upload = loadUploadForJob(jobId, uploadId)

  if (upload.status !== 'open') {
    throw new AppError(`Cannot complete multipart upload in '${upload.status}' state`, 409)
  }

  assertActiveLease(job)

  const sortedParts = [...input.parts]
    .sort((a, b) => a.part_number - b.part_number)
    .map((p) => ({ PartNumber: p.part_number, ETag: p.etag }))

  const client = createS3Client(target)
  let etag: string
  let bytesUploaded: number
  try {
    const completeRes = await client.send(
      new CompleteMultipartUploadCommand({
        Bucket: target.s3_bucket!,
        Key: upload.object_key,
        UploadId: upload.s3_upload_id,
        MultipartUpload: { Parts: sortedParts },
      }),
    )

    const headRes = await client.send(
      new HeadObjectCommand({
        Bucket: target.s3_bucket!,
        Key: upload.object_key,
      }),
    )

    etag = normalizeEtag(headRes.ETag ?? completeRes.ETag)
    bytesUploaded = headRes.ContentLength ?? 0
  } finally {
    client.destroy()
  }

  markMultipartUploadCompleted(upload.id, etag, bytesUploaded, new Date().toISOString())

  return {
    upload_id: upload.id,
    file_path: upload.file_path,
    etag,
    bytes_uploaded: bytesUploaded,
  }
}

export async function abortMultipartUpload(
  jobId: string,
  projectId: number,
  uploadId: string,
): Promise<AbortMultipartUploadResponse> {
  const { target } = loadAndValidateS3Job(jobId, projectId, 'abort multipart upload')
  const upload = loadUploadForJob(jobId, uploadId)

  if (upload.status === 'aborted') {
    return { upload_id: upload.id, status: 'aborted' }
  }
  if (upload.status === 'completed') {
    throw new AppError('Cannot abort a completed multipart upload', 409)
  }

  const client = createS3Client(target)
  try {
    await client.send(
      new AbortMultipartUploadCommand({
        Bucket: target.s3_bucket!,
        Key: upload.object_key,
        UploadId: upload.s3_upload_id,
      }),
    )
  } finally {
    client.destroy()
  }

  markMultipartUploadAborted(upload.id, new Date().toISOString())

  return { upload_id: upload.id, status: 'aborted' }
}
