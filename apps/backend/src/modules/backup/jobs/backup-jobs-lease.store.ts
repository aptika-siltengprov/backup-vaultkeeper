import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { computeLeaseExpiresAt } from './backup-jobs.domain.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import { getJobById, sweepExpiredJobs, updateStatus } from './backup-jobs.store.js'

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
  if (fresh.status === 'triggered') {
    const startedAt = new Date().toISOString()
    const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
    return db.transaction(() => {
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(
        leaseExpiresAt,
        jobId,
      )
      return updateStatus(jobId, 'in_progress', {
        started_at: startedAt,
      })
    })()
  }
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
