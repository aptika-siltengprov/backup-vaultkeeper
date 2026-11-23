import { randomUUID } from 'node:crypto'
import { config } from '../../../config/index.js'
import { AppError } from '../../../utils/app-error.js'
import { getStorageTargetWithSecrets } from '../storage-targets/storage-targets.store.js'
import { buildJobFilePrefix, validateFileName } from './backup-jobs.domain.js'
import { markInProgress } from './backup-jobs-lifecycle.service.js'
import { getJobById, sweepExpiredJobs } from './backup-jobs.store.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import {
  abortS3MultipartUpload,
  completeAndHeadS3MultipartUpload,
  createS3MultipartUpload,
  presignS3UploadParts,
  type StorageTargetWithSecrets,
} from './backup-multipart-s3.adapter.js'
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

function assertOpenUpload(upload: MultipartUploadRecord, actionLabel: string): void {
  if (upload.status !== 'open') {
    throw new AppError(`Cannot ${actionLabel} multipart upload in '${upload.status}' state`, 409)
  }
}

function assertActiveLease(job: BackupJob): number {
  if (!job.lease_expires_at) {
    throw new AppError('Backup job has no active lease', 409)
  }
  const remainingLeaseSeconds = Math.floor((Date.parse(job.lease_expires_at) - Date.now()) / 1000)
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

  const s3UploadId = await createS3MultipartUpload(target, objectKey, input.content_type)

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
  assertOpenUpload(upload, 'sign parts for')

  const remainingLeaseSeconds = assertActiveLease(job)
  const ttlSeconds = Math.min(config.backupPresignedUrlTtlSeconds, remainingLeaseSeconds)

  const parts = await presignS3UploadParts(
    target,
    upload.object_key,
    upload.s3_upload_id,
    input.part_numbers,
    ttlSeconds,
  )

  return {
    upload_id: upload.id,
    expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    parts,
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
  assertOpenUpload(upload, 'complete')

  assertActiveLease(job)

  const sortedParts = [...input.parts]
    .sort((a, b) => a.part_number - b.part_number)
    .map((p) => ({ PartNumber: p.part_number, ETag: p.etag }))

  const { etag, bytesUploaded } = await completeAndHeadS3MultipartUpload(
    target,
    upload.object_key,
    upload.s3_upload_id,
    sortedParts,
  )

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

  await abortS3MultipartUpload(target, upload.object_key, upload.s3_upload_id)

  markMultipartUploadAborted(upload.id, new Date().toISOString())

  return { upload_id: upload.id, status: 'aborted' }
}
