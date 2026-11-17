import { db } from '../../../db.js'
import { getNextCronRun } from './backup-summary.domain.js'

export interface BackupProjectSummary {
  configured: boolean
  lastJobStatus: string | null
  lastJobAt: string | null
  nextScheduleRun: string | null
  defaultStorageTargetName: string | null
}

interface ProjectBackupRow {
  id: number
  default_storage_target_id: number | null
  target_name: string | null
  backup_schedule: string | null
}

interface LastJobRow {
  project_id: number
  status: string
  triggered_at: string
}

export function getBackupSummariesByProjectIds(
  projectIds: number[],
): Map<number, BackupProjectSummary> {
  const result = new Map<number, BackupProjectSummary>()
  if (projectIds.length === 0) return result

  const placeholders = projectIds.map(() => '?').join(', ')

  const projectRows = db
    .prepare(
      `
      SELECT p.id, p.default_storage_target_id, st.name AS target_name, p.backup_schedule
      FROM projects p
      LEFT JOIN storage_targets st ON st.id = p.default_storage_target_id AND st.deleted_at IS NULL
      WHERE p.id IN (${placeholders})
      `,
    )
    .all(...projectIds) as ProjectBackupRow[]

  for (const row of projectRows) {
    result.set(row.id, {
      configured: row.default_storage_target_id !== null || row.backup_schedule !== null,
      lastJobStatus: null,
      lastJobAt: null,
      nextScheduleRun: getNextCronRun(row.backup_schedule),
      defaultStorageTargetName: row.target_name ?? null,
    })
  }

  const jobRows = db
    .prepare(
      `
      SELECT project_id, status, triggered_at
      FROM backup_jobs
      WHERE project_id IN (${placeholders})
      ORDER BY triggered_at DESC
      `,
    )
    .all(...projectIds) as LastJobRow[]

  for (const row of jobRows) {
    const entry = result.get(row.project_id)
    if (entry && entry.lastJobStatus === null) {
      entry.lastJobStatus = row.status
      entry.lastJobAt = row.triggered_at
      entry.configured = true
    }
  }

  return result
}
