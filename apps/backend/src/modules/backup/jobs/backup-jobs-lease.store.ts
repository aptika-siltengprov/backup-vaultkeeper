import { config } from '../../../config/index.js'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { computeLeaseExpiresAt } from './backup-jobs.domain.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import { getJobById } from './backup-jobs.store.js'

const TRIGGERED_TIMEOUT_MS = 30_000

export function sweepExpiredJobs(projectOrAppId?: number): number {
  const now = new Date().toISOString()
  const triggeredCutoff = new Date(Date.now() - TRIGGERED_TIMEOUT_MS).toISOString()
  const maxRuntimeCutoff = new Date(
    Date.now() - config.backupJobMaxRuntimeHours * 3_600_000,
  ).toISOString()
  const scopeClause = projectOrAppId !== undefined ? '(project_id = ? OR app_id = ?) AND ' : ''
  const scopeParams = projectOrAppId !== undefined ? [projectOrAppId, projectOrAppId] : []

  const r1 = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'failed', error_message = 'Job timed out', completed_at = ?, updated_at = ?
       WHERE ${scopeClause}status = 'triggered' AND triggered_at < ?`,
    )
    .run(now, now, ...scopeParams, triggeredCutoff)
  const r2 = db
    .prepare(
      `UPDATE backup_jobs
       SET status = 'failed', error_message = 'Job lease expired', completed_at = ?, updated_at = ?
       WHERE ${scopeClause}status = 'in_progress'
         AND ((lease_expires_at IS NOT NULL AND lease_expires_at < ?)
           OR (started_at IS NOT NULL AND started_at < ?))`,
    )
    .run(now, now, ...scopeParams, now, maxRuntimeCutoff)
  return r1.changes + r2.changes
}

export function renewJobLease(jobId: string, projectId: number): BackupJob {
  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if ((job.project_id ?? job.app_id) !== projectId) {
    throw new AppError('Backup job not found', 404)
  }

  sweepExpiredJobs(projectId)
  const fresh = getJobById(jobId)!
  if (fresh.status !== 'in_progress') {
    throw new AppError(`Cannot renew lease for job in status '${fresh.status}'`, 409)
  }

  const nowIso = new Date().toISOString()
  const startedAt = fresh.started_at ?? fresh.triggered_at
  const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
  db.prepare('UPDATE backup_jobs SET lease_expires_at = ?, updated_at = ? WHERE id = ?').run(
    leaseExpiresAt,
    nowIso,
    jobId,
  )
  return getJobById(jobId)!
}
