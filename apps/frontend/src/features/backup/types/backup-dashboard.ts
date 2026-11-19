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
}

export function mapDashboardStatsResponse(res: DashboardStatsResponse): DashboardStats {
  return {
    appsCount: res.apps_count,
    storageTargetsCount: res.storage_targets_count,
    recentJobs: res.recent_jobs.map(mapBackupJobResponse),
    jobsByStatus: res.jobs_by_status,
    activeJobsCount: res.active_jobs_count,
    overdueProjects: res.overdue_projects ?? [],
  }
}
