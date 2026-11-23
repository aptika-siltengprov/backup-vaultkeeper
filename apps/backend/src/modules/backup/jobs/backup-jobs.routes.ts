import { Router } from 'express'
import { requireAuth } from '../../../platform/index.js'
import { requireBackupKey } from '../backup-keys/require-backup-key.js'
import { triggerBackup } from './backup-jobs.trigger.js'
import { listBackupJobsForApp, getJobById } from './backup-jobs.store.js'
import { renewJobLease } from './backup-jobs-lease.store.js'
import {
  cancelJob,
  getActiveBackupJob,
  reportResult,
  startSelfBackup,
} from './backup-jobs-lifecycle.service.js'
import { parseIdempotencyKey } from './backup-jobs.domain.js'
import { getBackupFileStream } from './backup-download.service.js'
import { streamLocalBackupUpload } from './backup-upload.service.js'
import { issueS3UploadGrant } from './backup-upload-grant.service.js'
import {
  abortMultipartUpload,
  completeMultipartUpload,
  initiateMultipartUpload,
  signMultipartUploadParts,
} from './backup-multipart-upload.service.js'
import {
  completeMultipartUploadSchema,
  initiateMultipartUploadSchema,
  signMultipartPartsSchema,
} from './backup-multipart-upload.schemas.js'
import { verifyBackupFile, getVerificationsForJob } from './backup-verification.service.js'
import {
  startSelfBackupSchema,
  resultCallbackSchema,
  triggerBackupSchema,
  uploadUrlRequestSchema,
} from './backup-jobs.schemas.js'
import { AppError } from '../../../utils/app-error.js'
import { wrap } from '../../../utils/wrap.js'
import { parseId, parseOrThrow } from '../../../utils/validation.js'

const router = Router()

// GET /api/backup-jobs
router.get(
  '/',
  requireAuth,
  wrap((req, res) => {
    const appId = parseId(req.query.app_id, 'app_id')

    const jobs = listBackupJobsForApp(appId)
    res.status(200).json(jobs)
  }),
)

// POST /api/backup-jobs/trigger
router.post(
  '/trigger',
  requireAuth,
  wrap(async (req, res) => {
    const body = parseOrThrow(triggerBackupSchema, req.body)

    const job = await triggerBackup(body.app_id, {
      mode: 'manual',
      storageTargetId: body.storage_target_id,
    })

    if (job.status === 'triggered') {
      res.status(201).json(job)
    } else {
      res.status(502).json(job)
    }
  }),
)

// POST /api/backup-jobs/:id/cancel
router.post(
  '/:id/cancel',
  requireAuth,
  wrap((req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }
    const appId = parseId(req.query.app_id, 'app_id')

    const job = cancelJob(jobId, appId)
    res.status(200).json(job)
  }),
)

// POST /api/backup-jobs/start
router.post(
  '/start',
  requireBackupKey,
  wrap((req, res) => {
    const body = parseOrThrow(startSelfBackupSchema, req.body ?? {})
    const idempotencyKey = parseIdempotencyKey(req.headers['idempotency-key'])
    const result = startSelfBackup(req.projectId!, body.storage_target_id, idempotencyKey)
    res.status(201).json(result)
  }),
)

// GET /api/backup-jobs/active
router.get(
  '/active',
  requireBackupKey,
  wrap((req, res) => {
    const active = getActiveBackupJob(req.projectId!)
    if (!active) {
      res.status(204).send()
      return
    }
    res.status(200).json(active)
  }),
)

// POST /api/backup-jobs/report (retired)
router.post('/report', requireBackupKey, (_req, res) => {
  res.status(410).json({
    error: 'Gone',
    message:
      'POST /api/backup-jobs/report is retired. Use POST /api/backup-jobs/start to begin a backup and POST /api/backup-jobs/:id/result to report completion.',
  })
})

// POST /api/backup-jobs/:id/heartbeat
router.post(
  '/:id/heartbeat',
  requireBackupKey,
  wrap((req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }

    const updatedJob = renewJobLease(jobId, req.projectId!)

    res.status(200).json(updatedJob)
  }),
)

// POST /api/backup-jobs/:id/upload-url
router.post(
  '/:id/upload-url',
  requireBackupKey,
  wrap(async (req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }
    const body = parseOrThrow(uploadUrlRequestSchema, req.body)
    const grant = await issueS3UploadGrant(jobId, req.projectId!, body)
    res.status(200).json(grant)
  }),
)

// POST /api/backup-jobs/:id/multipart-uploads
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

// POST /api/backup-jobs/:id/multipart-uploads/:uploadId/parts
router.post(
  '/:id/multipart-uploads/:uploadId/parts',
  requireBackupKey,
  wrap(async (req, res) => {
    const jobId = req.params.id
    const uploadId = req.params.uploadId
    if (typeof jobId !== 'string' || typeof uploadId !== 'string') {
      throw new AppError('Invalid job or upload ID', 400)
    }
    const body = parseOrThrow(signMultipartPartsSchema, req.body)
    const result = await signMultipartUploadParts(jobId, req.projectId!, uploadId, body)
    res.status(200).json(result)
  }),
)

// POST /api/backup-jobs/:id/multipart-uploads/:uploadId/complete
router.post(
  '/:id/multipart-uploads/:uploadId/complete',
  requireBackupKey,
  wrap(async (req, res) => {
    const jobId = req.params.id
    const uploadId = req.params.uploadId
    if (typeof jobId !== 'string' || typeof uploadId !== 'string') {
      throw new AppError('Invalid job or upload ID', 400)
    }
    const body = parseOrThrow(completeMultipartUploadSchema, req.body)
    const result = await completeMultipartUpload(jobId, req.projectId!, uploadId, body)
    res.status(200).json(result)
  }),
)

// POST /api/backup-jobs/:id/multipart-uploads/:uploadId/abort
router.post(
  '/:id/multipart-uploads/:uploadId/abort',
  requireBackupKey,
  wrap(async (req, res) => {
    const jobId = req.params.id
    const uploadId = req.params.uploadId
    if (typeof jobId !== 'string' || typeof uploadId !== 'string') {
      throw new AppError('Invalid job or upload ID', 400)
    }
    const result = await abortMultipartUpload(jobId, req.projectId!, uploadId)
    res.status(200).json(result)
  }),
)

// PUT /api/backup-jobs/:id/upload
router.put(
  '/:id/upload',
  requireBackupKey,
  wrap(async (req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }

    const fileName = req.query.file_name ?? req.get('x-file-name')
    const result = await streamLocalBackupUpload(jobId, req.projectId!, fileName, req)
    res.status(200).json(result)
  }),
)

// POST /api/backup-jobs/:id/result
router.post(
  '/:id/result',
  requireBackupKey,
  wrap(async (req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }
    const body = parseOrThrow(resultCallbackSchema, req.body)

    const updatedJob = await reportResult(jobId, req.projectId!, body)

    res.status(200).json(updatedJob)
  }),
)

// GET /api/backup-jobs/:id
router.get(
  '/:id',
  requireAuth,
  wrap((req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }

    const job = getJobById(jobId)
    if (!job) {
      throw new AppError('Backup job not found', 404)
    }

    res.status(200).json(job)
  }),
)

// GET /api/backup-jobs/:id/download
router.get(
  '/:id/download',
  requireAuth,
  wrap(async (req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }

    const { stream, fileName, contentType, contentLength } = await getBackupFileStream(jobId)

    const safeFileName =
      fileName.replace(/[\r\n"\\/;]/g, '_').replace(/[^\x20-\x7E]/g, '_') || 'backup'
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`)
    res.setHeader('Content-Type', contentType)
    if (contentLength !== undefined) {
      res.setHeader('Content-Length', contentLength)
    }

    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream backup file' })
      }
    })

    stream.pipe(res)
  }),
)

// POST /api/backup-jobs/:id/verify
router.post(
  '/:id/verify',
  requireAuth,
  wrap(async (req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }

    const verification = await verifyBackupFile(jobId, 'user')
    res.status(201).json(verification)
  }),
)

// GET /api/backup-jobs/:id/verifications
router.get(
  '/:id/verifications',
  requireAuth,
  wrap((req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }

    const verifications = getVerificationsForJob(jobId)
    res.status(200).json(verifications)
  }),
)

export { router as backupJobsRouter }
