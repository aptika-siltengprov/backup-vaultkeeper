import type { Router } from 'express'
import { AppError } from '../../../utils/app-error.js'
import { parseOrThrow } from '../../../utils/validation.js'
import { wrap } from '../../../utils/wrap.js'
import { requireBackupKey } from '../backup-keys/require-backup-key.js'
import {
  completeMultipartUploadSchema,
  initiateMultipartUploadSchema,
  signMultipartPartsSchema,
} from './backup-multipart-upload.schemas.js'
import {
  abortMultipartUpload,
  completeMultipartUpload,
  initiateMultipartUpload,
  signMultipartUploadParts,
} from './backup-multipart-upload.service.js'

function requireMultipartIds(params: Record<string, string | string[] | undefined>): {
  jobId: string
  uploadId: string
} {
  const { id: jobId, uploadId } = params
  if (typeof jobId !== 'string' || typeof uploadId !== 'string') {
    throw new AppError('Invalid job or upload ID', 400)
  }
  return { jobId, uploadId }
}

/** Registers S3 Multipart Upload lifecycle routes on the backup jobs router. */
export function registerMultipartUploadRoutes(router: Router): void {
  router.post(
    '/:id/multipart-uploads',
    requireBackupKey,
    wrap(async (req, res) => {
      const jobId = req.params.id
      if (typeof jobId !== 'string') {
        throw new AppError('Invalid job ID', 400)
      }
      const body = parseOrThrow(initiateMultipartUploadSchema, req.body)
      const result = await initiateMultipartUpload(jobId, req.projectId!, body)
      res.status(result.created ? 201 : 200).json(result.upload)
    }),
  )

  router.post(
    '/:id/multipart-uploads/:uploadId/parts',
    requireBackupKey,
    wrap(async (req, res) => {
      const { jobId, uploadId } = requireMultipartIds(req.params)
      const body = parseOrThrow(signMultipartPartsSchema, req.body)
      const result = await signMultipartUploadParts(jobId, req.projectId!, uploadId, body)
      res.status(200).json(result)
    }),
  )

  router.post(
    '/:id/multipart-uploads/:uploadId/complete',
    requireBackupKey,
    wrap(async (req, res) => {
      const { jobId, uploadId } = requireMultipartIds(req.params)
      const body = parseOrThrow(completeMultipartUploadSchema, req.body)
      const result = await completeMultipartUpload(jobId, req.projectId!, uploadId, body)
      res.status(200).json(result)
    }),
  )

  router.post(
    '/:id/multipart-uploads/:uploadId/abort',
    requireBackupKey,
    wrap(async (req, res) => {
      const { jobId, uploadId } = requireMultipartIds(req.params)
      const result = await abortMultipartUpload(jobId, req.projectId!, uploadId)
      res.status(200).json(result)
    }),
  )
}
