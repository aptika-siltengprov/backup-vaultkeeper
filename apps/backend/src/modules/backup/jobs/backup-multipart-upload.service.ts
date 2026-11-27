import { randomUUID } from 'node:crypto'
import { config } from '../../../config/index.js'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { logger } from '../../../utils/logger.js'
import { buildS3ObjectKey } from '../storage-drivers/s3-key.js'
import { buildJobFilePrefix, isTerminalStatus, validateFileName } from './backup-jobs.domain.js'
import { getJobById } from './backup-jobs.store.js'
import {
  assertActiveLease,
  loadActiveJobForProject,
  markInProgress,
} from './backup-jobs-lifecycle.service.js'
import {
  abortS3MultipartUpload,
  completeAndHeadS3MultipartUpload,
  createS3MultipartUpload,
  presignS3UploadParts,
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

function loadAndValidateS3Job(jobId: string, projectId: number, actionLabel: string) {
  return loadActiveJobForProject(jobId, projectId, {
    ownershipErrorStatus: 403,
    actionLabel,
    requiredTargetType: 's3',
    nonMatchingTargetMessage: 'Multipart uploads are only supported for s3 storage targets',
  })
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

function resolveExistingOpenUpload(
  existingOpen: MultipartUploadRecord,
  fileName: string,
): { created: boolean; upload: InitiateMultipartUploadResponse } {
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

function isSqliteUniqueConstraintError(err: unknown): boolean {
  return err instanceof Error && (err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE'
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
    return resolveExistingOpenUpload(existingOpen, fileName)
  }

  const relativeFilePath = `${buildJobFilePrefix(projectId, jobId)}${fileName}`
  const objectKey = buildS3ObjectKey(target.s3_path, relativeFilePath)

  const s3UploadId = await createS3MultipartUpload(target, objectKey, input.content_type)

  let record: MultipartUploadRecord
  try {
    record = db.transaction(() => {
      const currentJob = getJobById(jobId)
      if (!currentJob || isTerminalStatus(currentJob.status)) {
        throw new AppError(
          `Cannot initiate multipart upload for job in '${currentJob?.status ?? 'missing'}' state`,
          409,
        )
      }
      return createMultipartUploadRecord({
        id: randomUUID(),
        backup_job_id: jobId,
        s3_upload_id: s3UploadId,
        file_name: fileName,
        file_path: relativeFilePath,
        object_key: objectKey,
        now: new Date().toISOString(),
      })
    })()
  } catch (err: unknown) {
    if (err instanceof AppError && err.statusCode === 409) {
      await abortS3MultipartUpload(target, objectKey, s3UploadId).catch((abortErr: unknown) => {
        logger.warn(
          'Best-effort S3 AbortMultipartUpload failed after job became terminal during initiate for job %s: %s',
          jobId,
          abortErr instanceof Error ? abortErr.message : String(abortErr),
        )
      })
      throw err
    }
    if (isSqliteUniqueConstraintError(err)) {
      await abortS3MultipartUpload(target, objectKey, s3UploadId).catch((abortErr: unknown) => {
        logger.warn(
          'Best-effort S3 AbortMultipartUpload failed after concurrent initiate race for job %s: %s',
          jobId,
          abortErr instanceof Error ? abortErr.message : String(abortErr),
        )
      })
      const winner = getOpenMultipartUploadForJob(jobId)
      if (winner) {
        return resolveExistingOpenUpload(winner, fileName)
      }
    }
    throw err
  }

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
  const existingJob = getJobById(jobId)
  if (!existingJob) {
    throw new AppError('Backup job not found', 404)
  }
  if (existingJob.project_id !== projectId) {
    throw new AppError('Backup job does not belong to this project', 403)
  }

  const upload = loadUploadForJob(jobId, uploadId)
  if (upload.status === 'completed') {
    return {
      upload_id: upload.id,
      file_path: upload.file_path,
      etag: upload.etag ?? '',
      bytes_uploaded: upload.bytes_uploaded ?? 0,
    }
  }

  const { job, target } = loadAndValidateS3Job(jobId, projectId, 'complete multipart upload')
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
