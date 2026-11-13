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
}

export function mapDashboardStatsResponse(res: DashboardStatsResponse): DashboardStats {
  return {
    appsCount: res.apps_count,
    storageTargetsCount: res.storage_targets_count,
    recentJobs: res.recent_jobs.map(mapBackupJobResponse),
    jobsByStatus: res.jobs_by_status,
    activeJobsCount: res.active_jobs_count,
  }
}
