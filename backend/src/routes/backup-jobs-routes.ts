import { Router } from 'express'
import { requireAuth, requireAppKey } from '../services/auth-service.js'
import { getStorageTargetById } from '../services/storage-targets-service.js'
import {
  createJob,
  getJobById,
  updateStatus,
  triggerBackupJob,
  listBackupJobsForApp,
} from '../services/backup-jobs-service.js'
import {
  selfReportBackupSchema,
  resultCallbackSchema,
  triggerBackupSchema,
} from '../types/backup-jobs-schemas.js'
import { sendTrigger } from '../services/trigger-sender.js'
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

    const { job, appUrl, triggerToken, callbackUrl } = triggerBackupJob(
      body.app_id,
      body.storage_target_id,
    )

    const result = await sendTrigger(appUrl, triggerToken, job.id, callbackUrl)

    if (result.success) {
      res.status(201).json(job)
    } else {
      updateStatus(job.id, 'rejected', {
        error_message: result.error || `App returned ${result.status}`,
      })
      const updatedJob = getJobById(job.id)!
      res.status(502).json(updatedJob)
    }
  }),
)

// POST /api/backup-jobs/report
router.post(
  '/report',
  requireAppKey,
  wrap((req, res) => {
    const body = parseOrThrow(selfReportBackupSchema, req.body)

    // Verify Storage Target exists, is not deleted, and is active
    const target = getStorageTargetById(body.storage_target_id)
    if (!target || target.status !== 'active') {
      throw new AppError('Storage target not found or is inactive', 400)
    }

    const now = new Date().toISOString()
    const job = createJob({
      app_id: req.appId!,
      storage_target_id: body.storage_target_id,
      triggered_by: 'self',
      status: body.status,
      bytes_uploaded: body.bytes_uploaded,
      duration_seconds: body.duration_seconds,
      error_message: body.error_message,
      triggered_at: now,
      started_at: now,
      completed_at: now,
    })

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

    // Lookup backup job
    const job = getJobById(jobId)
    if (!job || job.app_id !== req.appId) {
      throw new AppError('Backup job not found', 404)
    }

    const now = new Date().toISOString()
    const updatedJob = updateStatus(jobId, body.status, {
      completed_at: now,
      bytes_uploaded: body.bytes_uploaded,
      duration_seconds: body.duration_seconds,
      error_message: body.error_message,
    })

    res.status(200).json(updatedJob)
  }),
)

export { router as backupJobsRouter }
