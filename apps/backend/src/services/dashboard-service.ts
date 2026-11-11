import { db } from '../db.js'
import type { DashboardStatsResponse, DashboardBackupJobResponse } from '../types/index.js'

export function getDashboardStats(): DashboardStatsResponse {
  // 1. Total count of active (non-deleted) apps
  const appsCountRow = db
    .prepare('SELECT COUNT(*) as count FROM apps WHERE deleted_at IS NULL')
    .get() as { count: number }
  const apps_count = appsCountRow.count

  // 2. Total count of active (non-deleted) storage targets
  const storageTargetsCountRow = db
    .prepare('SELECT COUNT(*) as count FROM storage_targets WHERE deleted_at IS NULL')
    .get() as { count: number }
  const storage_targets_count = storageTargetsCountRow.count

  // 3. Count of currently running jobs (status triggered or in_progress)
  const activeJobsCountRow = db
    .prepare(
      `
      SELECT COUNT(*) as count
      FROM backup_jobs bj
      INNER JOIN apps a ON bj.app_id = a.id
      WHERE a.deleted_at IS NULL AND bj.status IN ('triggered', 'in_progress')
    `,
    )
    .get() as { count: number }
  const active_jobs_count = activeJobsCountRow.count

  // 4. Last 10 backup jobs across all active apps, sorted by triggered_at DESC
  const recent_jobs = db
    .prepare(
      `
      SELECT bj.*, a.name as app_name, COALESCE(st.name, 'Unknown Target') as storage_target_name
      FROM backup_jobs bj
      INNER JOIN apps a ON bj.app_id = a.id
      LEFT JOIN storage_targets st ON bj.storage_target_id = st.id
      WHERE a.deleted_at IS NULL
      ORDER BY bj.triggered_at DESC
      LIMIT 10
    `,
    )
    .all() as DashboardBackupJobResponse[]

  // 5. Backup jobs in the last 7 days grouped by status
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const statusRows = db
    .prepare(
      `
      SELECT bj.status, COUNT(*) as count
      FROM backup_jobs bj
      INNER JOIN apps a ON bj.app_id = a.id
      WHERE a.deleted_at IS NULL AND bj.triggered_at >= ?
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

  return {
    apps_count,
    storage_targets_count,
    recent_jobs,
    jobs_by_status,
    active_jobs_count,
  }
}
