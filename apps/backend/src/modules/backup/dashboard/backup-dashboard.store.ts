import { db } from '../../../db.js'
import { deriveBackupOverdue } from '../jobs/backup-overdue.domain.js'
import type {
  DashboardStatsResponse,
  DashboardBackupJobResponse,
  OverdueProjectResponse,
  VerificationFailedProjectResponse,
} from './backup-dashboard.schemas.js'

export function getDashboardStats(): DashboardStatsResponse {
  const appsCountRow = db
    .prepare('SELECT COUNT(*) as count FROM projects WHERE archived_at IS NULL')
    .get() as { count: number }
  const apps_count = appsCountRow.count

  const storageTargetsCountRow = db
    .prepare('SELECT COUNT(*) as count FROM storage_targets WHERE deleted_at IS NULL')
    .get() as { count: number }
  const storage_targets_count = storageTargetsCountRow.count

  const activeJobsCountRow = db
    .prepare(
      `
      SELECT COUNT(*) as count
      FROM backup_jobs bj
      INNER JOIN projects p ON bj.project_id = p.id
      WHERE p.archived_at IS NULL AND bj.status IN ('triggered', 'in_progress')
    `,
    )
    .get() as { count: number }
  const active_jobs_count = activeJobsCountRow.count

  const recent_jobs = db
    .prepare(
      `
      SELECT bj.*, p.name as project_name, p.name as app_name, COALESCE(st.name, 'Unknown Target') as storage_target_name
      FROM backup_jobs bj
      INNER JOIN projects p ON bj.project_id = p.id
      LEFT JOIN storage_targets st ON bj.storage_target_id = st.id
      WHERE p.archived_at IS NULL
      ORDER BY bj.triggered_at DESC
      LIMIT 10
    `,
    )
    .all() as DashboardBackupJobResponse[]

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const statusRows = db
    .prepare(
      `
      SELECT bj.status, COUNT(*) as count
      FROM backup_jobs bj
      INNER JOIN projects p ON bj.project_id = p.id
      WHERE p.archived_at IS NULL AND bj.triggered_at >= ?
      GROUP BY bj.status
    `,
    )
    .all(sevenDaysAgo) as { status: string; count: number }[]

  const jobs_by_status = {
    success: 0,
    failed: 0,
    rejected: 0,
    in_progress: 0,
  }

  for (const row of statusRows) {
    if (row.status === 'success') {
      jobs_by_status.success = row.count
    } else if (row.status === 'failed') {
      jobs_by_status.failed = row.count
    } else if (row.status === 'rejected') {
      jobs_by_status.rejected = row.count
    } else if (row.status === 'in_progress' || row.status === 'triggered') {
      jobs_by_status.in_progress += row.count
    }
  }

  const activeProjects = db
    .prepare(
      `
      SELECT p.id, p.name, p.key, p.backup_schedule, p.expected_backup_interval_hours, p.created_at,
             (
               SELECT MAX(COALESCE(bj.completed_at, bj.triggered_at))
               FROM backup_jobs bj
               WHERE bj.project_id = p.id AND bj.status = 'success'
             ) AS last_success_at
      FROM projects p
      WHERE p.archived_at IS NULL
        AND (p.backup_schedule IS NOT NULL OR p.expected_backup_interval_hours IS NOT NULL)
      `,
    )
    .all() as Array<{
    id: number
    name: string
    key: string
    backup_schedule: string | null
    expected_backup_interval_hours: number | null
    created_at: string
    last_success_at: string | null
  }>

  const overdue_projects: OverdueProjectResponse[] = []
  for (const p of activeProjects) {
    const status = deriveBackupOverdue({
      archived: false,
      backupSchedule: p.backup_schedule,
      expectedBackupIntervalHours: p.expected_backup_interval_hours,
      lastSuccessAt: p.last_success_at,
      projectCreatedAt: p.created_at,
    })
    if (status.overdue) {
      overdue_projects.push({
        id: p.id,
        name: p.name,
        key: p.key,
        overdue: status.overdue,
        overdue_since: status.overdue_since,
      })
    }
  }

  const verification_failed_projects = db
    .prepare(
      `
      SELECT p.id, p.name, p.key, bj.id AS backup_job_id, bfv.verified_at, bfv.error_message
      FROM projects p
      INNER JOIN backup_jobs bj ON bj.id = (
        SELECT bj2.id
        FROM backup_jobs bj2
        WHERE bj2.project_id = p.id AND bj2.status = 'success'
        ORDER BY COALESCE(bj2.completed_at, bj2.triggered_at) DESC, bj2.id DESC
        LIMIT 1
      )
      INNER JOIN backup_file_verifications bfv ON bfv.id = (
        SELECT bfv2.id
        FROM backup_file_verifications bfv2
        WHERE bfv2.backup_job_id = bj.id
        ORDER BY bfv2.verified_at DESC, bfv2.id DESC
        LIMIT 1
      )
      WHERE p.archived_at IS NULL AND bfv.status = 'failed'
      ORDER BY bfv.verified_at DESC
      `,
    )
    .all() as VerificationFailedProjectResponse[]

  return {
    apps_count,
    storage_targets_count,
    recent_jobs,
    jobs_by_status,
    active_jobs_count,
    overdue_projects,
    verification_failed_projects,
  }
}
