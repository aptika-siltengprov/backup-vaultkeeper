export type BackupFailureReason =
  | 'startup_timeout'
  | 'lease_expired'
  | 'verification_failed'
  | 'client_reported'
  | 'trigger_rejected'
  | 'concurrency_conflict'
  | 'cancelled'

const FAILURE_REASON_LABELS: Record<BackupFailureReason, string> = {
  startup_timeout: 'Startup timeout',
  lease_expired: 'Lease expired',
  verification_failed: 'Verification failed',
  client_reported: 'Client reported failure',
  trigger_rejected: 'Trigger rejected',
  concurrency_conflict: 'Concurrency conflict',
  cancelled: 'Cancelled',
}

export function formatFailureReason(reason: BackupFailureReason): string {
  return FAILURE_REASON_LABELS[reason] ?? reason
}

export interface BackupJob {
  id: string
  appId: number
  storageTargetId: number
  storageTargetName: string
  triggeredBy: 'manual' | 'self' | 'scheduled'
  status: 'triggered' | 'in_progress' | 'success' | 'failed' | 'rejected'
  triggeredAt: string
  startedAt: string | null
  completedAt: string | null
  bytesUploaded: number | null
  durationSeconds: number | null
  errorMessage: string | null
  failureReason: BackupFailureReason | null
  fileName: string | null
  filePath: string | null
  callbackUrl: string | null
  createdAt: string
  updatedAt: string
  appName?: string
}

export interface BackupJobResponse {
  id: string
  app_id: number | null
  project_id?: number | null
  storage_target_id: number
  triggered_by: 'manual' | 'self' | 'scheduled'
  status: 'triggered' | 'in_progress' | 'success' | 'failed' | 'rejected'
  triggered_at: string
  started_at: string | null
  completed_at: string | null
  bytes_uploaded: number | null
  duration_seconds: number | null
  error_message: string | null
  failure_reason?: BackupFailureReason | null
  file_name: string | null
  file_path: string | null
  callback_url: string | null
  created_at: string
  updated_at: string
  storage_target_name?: string
  app_name?: string
}

export function mapBackupJobResponse(job: BackupJobResponse): BackupJob {
  return {
    id: job.id,
    appId: job.project_id ?? job.app_id ?? 0,
    storageTargetId: job.storage_target_id,
    storageTargetName: job.storage_target_name || 'Unknown Target',
    appName: job.app_name,
    triggeredBy: job.triggered_by,
    status: job.status,
    triggeredAt: job.triggered_at,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    bytesUploaded: job.bytes_uploaded,
    durationSeconds: job.duration_seconds,
    errorMessage: job.error_message,
    failureReason: job.failure_reason ?? null,
    fileName: job.file_name,
    filePath: job.file_path,
    callbackUrl: job.callback_url,
    createdAt: job.created_at,
    updatedAt: job.updated_at,
  }
}

export interface BackupFileVerification {
  id: number
  backupJobId: string
  status: 'success' | 'failed'
  verifiedAt: string
  errorMessage: string | null
  fileSizeOnTarget: number | null
  verifiedBy: 'user' | 'system'
}

export interface BackupFileVerificationResponse {
  id: number
  backup_job_id: string
  status: 'success' | 'failed'
  verified_at: string
  error_message: string | null
  file_size_on_target: number | null
  verified_by: 'user' | 'system'
}

export function mapBackupFileVerificationResponse(
  r: BackupFileVerificationResponse,
): BackupFileVerification {
  return {
    id: r.id,
    backupJobId: r.backup_job_id,
    status: r.status,
    verifiedAt: r.verified_at,
    errorMessage: r.error_message,
    fileSizeOnTarget: r.file_size_on_target,
    verifiedBy: r.verified_by,
  }
}
