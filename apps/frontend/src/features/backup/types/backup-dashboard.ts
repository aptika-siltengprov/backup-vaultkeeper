import type { BackupJob, BackupJobResponse } from './backup-job'
import { mapBackupJobResponse } from './backup-job'

export interface DashboardStats {
  appsCount: number
  storageTargetsCount: number
  recentJobs: BackupJob[]
  jobsByStatus: {
    success: number
    failed: number
    rejected: number
    in_progress: number
  }
  activeJobsCount: number
  overdueProjects?: Array<{
    id: number
    name: string
    key: string
    overdue: boolean
    overdue_since: string | null
  }>
  verificationFailedProjects?: Array<{
    id: number
    name: string
    key: string
    backupJobId: string
    verifiedAt: string
    errorMessage: string | null
  }>
}

export interface DashboardStatsResponse {
  apps_count: number
  storage_targets_count: number
  recent_jobs: BackupJobResponse[]
  jobs_by_status: {
    success: number
    failed: number
    rejected: number
    in_progress: number
  }
  active_jobs_count: number
  overdue_projects?: Array<{
    id: number
    name: string
    key: string
    overdue: boolean
    overdue_since: string | null
  }>
  verification_failed_projects?: Array<{
    id: number
    name: string
    key: string
    backup_job_id: string
    verified_at: string
    error_message: string | null
  }>
}

export function mapDashboardStatsResponse(res: DashboardStatsResponse): DashboardStats {
  return {
    appsCount: res.apps_count,
    storageTargetsCount: res.storage_targets_count,
    recentJobs: res.recent_jobs.map(mapBackupJobResponse),
    jobsByStatus: res.jobs_by_status,
    activeJobsCount: res.active_jobs_count,
    overdueProjects: res.overdue_projects ?? [],
    verificationFailedProjects: (res.verification_failed_projects ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      key: p.key,
      backupJobId: p.backup_job_id,
      verifiedAt: p.verified_at,
      errorMessage: p.error_message,
    })),
  }
}
