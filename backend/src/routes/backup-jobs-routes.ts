import { Router } from 'express'
import { requireAuth, requireAppKey } from '../services/auth-service.js'
import {
  triggerBackup,
  listBackupJobsForApp,
  cancelJob,
  reportResult,
  selfReport,
  getJobById,
} from '../services/backup-jobs-service.js'
import { getBackupFileStream } from '../services/backup-download-service.js'
import {
  verifyBackupFile,
  getVerificationsForJob,
} from '../services/backup-verification-service.js'
import {
  selfReportBackupSchema,
  resultCallbackSchema,
  triggerBackupSchema,
} from '../types/backup-jobs-schemas.js'
import { AppError } from '../utils/app-error.js'
import { wrap } from '../utils/wrap.js'
import { parseOrThrow } from '../utils/validation.js'

const router = Router()

// GET /api/backup-jobs
router.get(
  '/',
  requireAuth,
  wrap((req, res) => {
    const { app_id } = req.query
    if (app_id === undefined) {
      throw new AppError('app_id query parameter is required', 400)
    }
    const appId = Number(app_id)
    if (isNaN(appId) || !Number.isInteger(appId)) {
      throw new AppError('app_id must be an integer', 400)
    }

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
    const { app_id } = req.query
    if (app_id === undefined) {
      throw new AppError('app_id query parameter is required', 400)
    }
    const appId = Number(app_id)
    if (isNaN(appId) || !Number.isInteger(appId)) {
      throw new AppError('app_id must be an integer', 400)
    }

    const job = cancelJob(jobId, appId)
    res.status(200).json(job)
  }),
)

// POST /api/backup-jobs/report
router.post(
  '/report',
  requireAppKey,
  wrap((req, res) => {
    const body = parseOrThrow(selfReportBackupSchema, req.body)
    const job = selfReport(req.appId!, body)
    res.status(201).json(job)
  }),
)

// POST /api/backup-jobs/:id/result
router.post(
  '/:id/result',
  requireAppKey,
  wrap((req, res) => {
    const jobId = req.params.id
    if (typeof jobId !== 'string') {
      throw new AppError('Invalid job ID', 400)
    }
    const body = parseOrThrow(resultCallbackSchema, req.body)

    const updatedJob = reportResult(jobId, req.appId!, body)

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

    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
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
