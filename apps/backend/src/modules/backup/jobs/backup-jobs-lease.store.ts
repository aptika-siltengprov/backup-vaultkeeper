import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import { computeLeaseExpiresAt } from './backup-jobs.domain.js'
import type { BackupJob } from './backup-jobs.schemas.js'
import { getJobById, updateStatus } from './backup-jobs.store.js'
import { sweepExpiredJobsWithBestEffortCleanup } from './backup-multipart-cleanup.js'

export function refreshActiveJobLease(job: BackupJob): BackupJob {
  if (job.status === 'triggered') {
    const startedAt = new Date().toISOString()
    const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
    return db.transaction(() => {
      db.prepare('UPDATE backup_jobs SET lease_expires_at = ? WHERE id = ?').run(
        leaseExpiresAt,
        job.id,
      )
      return updateStatus(job.id, 'in_progress', {
        started_at: startedAt,
      })
    })()
  }

  const nowIso = new Date().toISOString()
  const startedAt = job.started_at ?? job.triggered_at
  const leaseExpiresAt = computeLeaseExpiresAt(startedAt)
  db.prepare('UPDATE backup_jobs SET lease_expires_at = ?, updated_at = ? WHERE id = ?').run(
    leaseExpiresAt,
    nowIso,
    job.id,
  )
  return getJobById(job.id)!
}

export function renewJobLease(jobId: string, projectId: number): BackupJob {
  const job = getJobById(jobId)
  if (!job) {
    throw new AppError('Backup job not found', 404)
  }
  if ((job.project_id ?? job.app_id) !== projectId) {
    throw new AppError('Backup job not found', 404)
  }

  sweepExpiredJobsWithBestEffortCleanup(projectId)
  const fresh = getJobById(jobId)!
  if (fresh.status !== 'triggered' && fresh.status !== 'in_progress') {
    throw new AppError(`Cannot renew lease for job in status '${fresh.status}'`, 409)
  }

  return refreshActiveJobLease(fresh)
}
