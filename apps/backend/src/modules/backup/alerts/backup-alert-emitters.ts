import { db } from '../../../db.js'
import { sendBackupAlert, type BackupAlertProject } from './backup-alert.service.js'

interface JobAlertInput {
  id: string
  app_id: number
  status: string
  failure_reason?: string | null
  triggered_by: string
  error_message?: string | null
}

function getAlertProject(appId: number): BackupAlertProject | undefined {
  const row = db.prepare('SELECT id, name FROM projects WHERE id = ?').get(appId) as
    { id: number; name: string } | undefined
  if (!row) {
    return undefined
  }
  return { id: row.id, name: row.name, key: String(row.id) }
}

export function emitBackupJobFailedAlert(job: JobAlertInput): void {
  const project = getAlertProject(job.app_id)
  if (!project) {
    return
  }
  const reason = job.failure_reason ?? 'unknown'
  void sendBackupAlert({
    event: 'backup_job_failed',
    severity: 'error',
    timestamp: new Date().toISOString(),
    message: `Backup job ${job.id} failed for project ${project.name} (${project.key}): ${reason}`,
    project,
    job: {
      id: job.id,
      status: job.status,
      failureReason: job.failure_reason ?? null,
      triggerSource: job.triggered_by,
      errorMessage: job.error_message ?? null,
    },
  })
}

export function emitScheduledTriggerRejectedAlert(job: JobAlertInput): void {
  const project = getAlertProject(job.app_id)
  if (!project) {
    return
  }
  void sendBackupAlert({
    event: 'scheduled_trigger_rejected',
    severity: 'error',
    timestamp: new Date().toISOString(),
    message: `Scheduled backup trigger rejected for project ${project.name} (${project.key}): ${job.error_message ?? 'trigger_rejected'}`,
    project,
    job: {
      id: job.id,
      status: job.status,
      failureReason: job.failure_reason ?? null,
      triggerSource: job.triggered_by,
      errorMessage: job.error_message ?? null,
    },
  })
}

export function emitVerificationFailedAlert(params: {
  project: BackupAlertProject
  totalChecked: number
  failedCount: number
  passedCount: number
  triggerSource: string
  jobIds: number[]
}): void {
  void sendBackupAlert({
    event: 'verification_failed',
    severity: 'error',
    timestamp: new Date().toISOString(),
    message: `Scheduled backup verification failed for project ${params.project.name} (${params.project.key}): ${params.failedCount}/${params.totalChecked} jobs failed`,
    project: params.project,
    verification: {
      totalChecked: params.totalChecked,
      failedCount: params.failedCount,
      passedCount: params.passedCount,
      triggerSource: params.triggerSource,
      jobIds: params.jobIds,
    },
  })
}
