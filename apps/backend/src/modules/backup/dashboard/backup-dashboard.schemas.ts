import type { BackupFailureReason } from '../jobs/backup-jobs.schemas.js'

export interface DashboardBackupJobResponse {
  id: string
  app_id: number
  storage_target_id: number
  triggered_by: 'manual' | 'self' | 'scheduled'
  status: 'triggered' | 'in_progress' | 'success' | 'failed' | 'rejected'
  triggered_at: string
  started_at: string | null
  completed_at: string | null
  bytes_uploaded: number | null
  duration_seconds: number | null
  error_message: string | null
  failure_reason: BackupFailureReason | null
  file_name: string | null
  file_path: string | null
  callback_url: string | null
  created_at: string
  updated_at: string
  app_name: string
  storage_target_name: string
}

export interface OverdueProjectResponse {
  id: number
  name: string
  key: string
  overdue: boolean
  overdue_since: string | null
}

export interface VerificationFailedProjectResponse {
  id: number
  name: string
  key: string
  backup_job_id: string
  verified_at: string
  error_message: string | null
}

export interface DashboardStatsResponse {
  apps_count: number
  storage_targets_count: number
  recent_jobs: DashboardBackupJobResponse[]
  jobs_by_status: {
    success: number
    failed: number
    rejected: number
    in_progress: number
  }
  active_jobs_count: number
  overdue_projects: OverdueProjectResponse[]
  verification_failed_projects: VerificationFailedProjectResponse[]
}
