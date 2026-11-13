import crypto from 'node:crypto'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { config } from '../../../config/index.js'
import { sendTrigger } from '../apps/trigger-sender.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import { createJob, getJobById, hasActiveJob, updateStatus } from './backup-jobs.store.js'
import { getDecryptedTriggerToken } from '../apps/apps.store.js'

export interface TriggerBackupOpts {
  mode: 'manual' | 'scheduled'
  storageTargetId?: number
}

export async function triggerBackup(appId: number, opts: TriggerBackupOpts): Promise<BackupJob> {
  const ctx = db.transaction(
    ():
      | { earlyExit: true; job: BackupJob }
      | {
          earlyExit: false
          job: BackupJob
          appUrl: string
          triggerToken: string
          callbackUrl: string
        } => {
      const app = db
        .prepare(
          'SELECT id, url, default_storage_target_id FROM apps WHERE id = ? AND deleted_at IS NULL',
        )
        .get(appId) as
        { id: number; url: string; default_storage_target_id: number | null } | undefined

      if (!app) {
        throw new AppError('App not found', 404)
      }

      const resolvedTargetId = opts.storageTargetId ?? app.default_storage_target_id
      if (!resolvedTargetId) {
        throw new AppError('No storage target specified and App has no default storage target', 400)
      }

      const target = db
        .prepare('SELECT id, status, deleted_at FROM storage_targets WHERE id = ?')
        .get(resolvedTargetId) as
        { id: number; status: string; deleted_at: string | null } | undefined

      if (!target || target.deleted_at !== null || target.status !== 'active') {
        throw new AppError('Storage target not found or is inactive', 400)
      }

      if (hasActiveJob(appId)) {
        const modeLabel =
          opts.mode === 'scheduled'
            ? 'Scheduled'
            : opts.mode.charAt(0).toUpperCase() + opts.mode.slice(1)
        if (opts.mode === 'manual') {
          throw new AppError('A backup is already in progress for this App', 409)
        }

        return {
          earlyExit: true as const,
          job: createJob({
            app_id: appId,
            storage_target_id: resolvedTargetId,
            triggered_by: opts.mode,
            status: 'rejected',
            error_message: `${modeLabel} backup skipped: another backup job is already in progress`,
            completed_at: new Date().toISOString(),
          }),
        }
      }

      const triggerToken = getDecryptedTriggerToken(appId)

      if (!triggerToken) {
        if (opts.mode === 'manual') {
          throw new AppError('App has no trigger token configured', 400)
        }

        return {
          earlyExit: true as const,
          job: createJob({
            app_id: appId,
            storage_target_id: resolvedTargetId,
            triggered_by: opts.mode,
            status: 'rejected',
            error_message: 'App has no trigger token configured',
            completed_at: new Date().toISOString(),
          }),
        }
      }

      const jobId = `bk_${crypto.randomBytes(16).toString('hex')}`
      const origin = new URL(config.betterAuthUrl).origin
      const callbackUrl = `${origin}/api/backup-jobs/${jobId}/result`

      const job = createJob({
        id: jobId,
        app_id: appId,
        storage_target_id: resolvedTargetId,
        triggered_by: opts.mode,
        status: 'triggered',
        callback_url: callbackUrl,
      })

      return {
        earlyExit: false as const,
        job,
        appUrl: app.url,
        triggerToken,
        callbackUrl,
      }
    },
  )()

  if (ctx.earlyExit) return ctx.job

  const result = await sendTrigger(
    ctx.appUrl,
    ctx.triggerToken,
    ctx.job.id,
    ctx.callbackUrl,
    ctx.job.storage_target_id,
  )

  if (!result.success) {
    updateStatus(ctx.job.id, 'rejected', {
      error_message: result.error || `App returned ${result.status}`,
    })
    const updatedJob = getJobById(ctx.job.id)
    if (!updatedJob) {
      throw new AppError('Failed to retrieve updated backup job', 500)
    }
    return updatedJob
  }

  return getJobById(ctx.job.id)!
}
