import crypto from 'node:crypto'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { config } from '../../../config/index.js'
import { sendTrigger } from '../apps/trigger-sender.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import { createJob, getJobById, updateStatus } from './backup-jobs.store.js'
import { getActiveJobForProject } from './backup-jobs-lifecycle.service.js'
import { decrypt } from '../../../utils/encryption.js'
import { emitScheduledTriggerRejectedAlert } from '../alerts/backup-alert-emitters.js'
import { logger } from '../../../utils/logger.js'
import { assertStorageTargetTypeEnabled } from '../storage-targets/storage-targets.domain.js'

export interface TriggerBackupOpts {
  mode: 'manual' | 'scheduled'
  storageTargetId?: number
}

export async function triggerBackup(appId: number, opts: TriggerBackupOpts): Promise<BackupJob> {
  return triggerProjectBackup(appId, opts)
}

async function dispatchTrigger(ctx: {
  job: BackupJob
  targetUrl: string
  triggerToken: string
  entityLabel: 'App' | 'Project'
}): Promise<BackupJob> {
  logger.info('Dispatching backup trigger', {
    jobId: ctx.job.id,
    entity: ctx.entityLabel,
    targetUrl: ctx.targetUrl,
    storageTargetId: ctx.job.storage_target_id,
  })

  const result = await sendTrigger(
    ctx.targetUrl,
    ctx.triggerToken,
    ctx.job.id,
    ctx.job.storage_target_id,
  )

  if (!result.success) {
    db.transaction(() => {
      const current = getJobById(ctx.job.id)
      if (!current || current.status !== 'triggered') {
        logger.info('Skipping trigger rejection because job already transitioned', {
          jobId: ctx.job.id,
          currentStatus: current?.status ?? 'missing',
        })
        return
      }
      logger.warn('Backup trigger dispatch failed, marking job rejected', {
        jobId: ctx.job.id,
        status: result.status,
        error: result.error,
      })
      updateStatus(ctx.job.id, 'rejected', {
        error_message: result.error || `${ctx.entityLabel} returned ${result.status}`,
        failure_reason: 'trigger_rejected',
      })
    })()
  } else {
    logger.info('Backup trigger accepted by target, awaiting start', {
      jobId: ctx.job.id,
      status: result.status,
    })
  }

  const updatedJob = getJobById(ctx.job.id)
  if (!updatedJob) {
    throw new AppError('Failed to retrieve updated backup job', 500)
  }
  if (
    !result.success &&
    updatedJob.status === 'rejected' &&
    updatedJob.triggered_by === 'scheduled'
  ) {
    emitScheduledTriggerRejectedAlert(updatedJob)
  }
  return updatedJob
}

export async function triggerProjectBackup(
  projectId: number,
  opts: TriggerBackupOpts,
): Promise<BackupJob> {
  logger.info('Starting project backup trigger', {
    projectId,
    mode: opts.mode,
    storageTargetId: opts.storageTargetId ?? null,
  })

  const ctx = db.transaction(
    (): {
      job: BackupJob
      projectUrl: string
      triggerToken: string
      skipDispatch?: boolean
    } => {
      const project = db
        .prepare(
          'SELECT id, url, trigger_token_encrypted, default_storage_target_id, archived_at FROM projects WHERE id = ?',
        )
        .get(projectId) as
        | {
            id: number
            url: string | null
            trigger_token_encrypted: string | null
            default_storage_target_id: number | null
            archived_at: string | null
          }
        | undefined

      if (!project) {
        throw new AppError('Project not found', 404)
      }

      if (project.archived_at !== null) {
        throw new AppError('Cannot modify an archived project until it is restored', 400)
      }

      if (!project.url || !project.trigger_token_encrypted) {
        throw new AppError('Project has no backup webhook URL or trigger token configured', 400)
      }

      const resolvedTargetId = opts.storageTargetId ?? project.default_storage_target_id
      if (!resolvedTargetId) {
        throw new AppError(
          'No storage target specified and Project has no default storage target',
          400,
        )
      }

      const target = db
        .prepare('SELECT id, type, status, deleted_at FROM storage_targets WHERE id = ?')
        .get(resolvedTargetId) as
        { id: number; type: string; status: string; deleted_at: string | null } | undefined

      if (!target || target.deleted_at !== null) {
        throw new AppError('Storage target not found', 400)
      }
      if (target.status !== 'active') {
        throw new AppError('Storage target is inactive', 400)
      }
      assertStorageTargetTypeEnabled(target.type)

      const activeJob = getActiveJobForProject(projectId)
      if (activeJob) {
        if (opts.mode === 'scheduled') {
          const rejectedJob = createJob({
            id: `bk_${crypto.randomBytes(16).toString('hex')}`,
            project_id: projectId,
            storage_target_id: resolvedTargetId,
            triggered_by: 'scheduled',
            status: 'rejected',
            completed_at: new Date().toISOString(),
            failure_reason: 'concurrency_conflict',
            error_message: `Skipped scheduled backup: active job ${activeJob.id} is already ${activeJob.status}`,
          })
          return {
            job: rejectedJob,
            projectUrl: project.url,
            triggerToken: '',
            skipDispatch: true,
          }
        }
        throw new AppError(
          'A backup is already in progress for this Project',
          409,
          true,
          undefined,
          { job_id: activeJob.id },
        )
      }

      const jobId = `bk_${crypto.randomBytes(16).toString('hex')}`
      const triggerToken = decrypt(project.trigger_token_encrypted, config.betterAuthSecret)

      const job = createJob({
        id: jobId,
        project_id: projectId,
        storage_target_id: resolvedTargetId,
        triggered_by: opts.mode,
        status: 'triggered',
      })

      return {
        job,
        projectUrl: project.url,
        triggerToken,
      }
    },
  )()

  if (ctx.skipDispatch) {
    return ctx.job
  }

  return dispatchTrigger({
    job: ctx.job,
    targetUrl: ctx.projectUrl,
    triggerToken: ctx.triggerToken,
    entityLabel: 'Project',
  })
}
