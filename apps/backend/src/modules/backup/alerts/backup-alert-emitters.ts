import { getProjectById } from '../../projects/index.js'
import {
  sendBackupAlert,
  type BackupAlertEvent,
  type BackupAlertProject,
} from './backup-alert.service.js'

interface JobAlertInput {
  id: string
  project_id?: number | null
  app_id?: number | null
  status: string
  failure_reason?: string | null
  triggered_by: string
  error_message?: string | null
}

function getAlertProject(projectId: number): BackupAlertProject | undefined {
  try {
    const project = getProjectById(projectId)
    return { id: project.id, name: project.name, key: project.key }
  } catch {
    return undefined
  }
}

function emitJobAlert(
  event: Extract<BackupAlertEvent, 'backup_job_failed' | 'scheduled_trigger_rejected'>,
  buildMessage: (project: BackupAlertProject) => string,
  job: JobAlertInput,
): void {
  const projectId = job.project_id ?? job.app_id
  if (!projectId) {
    return
  }
  const project = getAlertProject(projectId)
  if (!project) {
    return
  }
  void sendBackupAlert({
    event,
    severity: 'error',
    timestamp: new Date().toISOString(),
    message: buildMessage(project),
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

export function emitBackupJobFailedAlert(job: JobAlertInput): void {
  const reason = job.failure_reason ?? 'unknown'
  emitJobAlert(
    'backup_job_failed',
    (project) =>
      `Backup job ${job.id} failed for project ${project.name} (${project.key}): ${reason}`,
    job,
  )
}

export function emitScheduledTriggerRejectedAlert(job: JobAlertInput): void {
  emitJobAlert(
    'scheduled_trigger_rejected',
    (project) =>
      `Scheduled backup trigger rejected for project ${project.name} (${project.key}): ${job.error_message ?? 'trigger_rejected'}`,
    job,
  )
}

export function emitVerificationFailedAlert(params: {
  project: BackupAlertProject
  totalChecked: number
  failedCount: number
  passedCount: number
  triggerSource: string
  jobIds: Array<string | number>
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

export function emitBackupOverdueAlert(params: {
  project: BackupAlertProject
  overdueSince: string
}): void {
  void sendBackupAlert({
    event: 'backup_overdue',
    severity: 'warning',
    timestamp: new Date().toISOString(),
    message: `Backup is overdue for project ${params.project.name} (${params.project.key}) since ${params.overdueSince}`,
    project: params.project,
    overdue: {
      overdueSince: params.overdueSince,
    },
  })
}
