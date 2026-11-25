import { db } from '../../../db.js'
import { getNextCronRun } from './backup-summary.domain.js'
import { deriveBackupOverdue } from './backup-overdue.domain.js'

export interface BackupProjectSummary {
  configured: boolean
  lastJobStatus: string | null
  lastJobAt: string | null
  nextScheduleRun: string | null
  defaultStorageTargetName: string | null
  overdue: boolean
  overdue_since: string | null
  lastVerificationStatus: 'success' | 'failed' | null
  lastVerifiedAt: string | null
}

interface ProjectBackupRow {
  id: number
  default_storage_target_id: number | null
  target_name: string | null
  backup_schedule: string | null
  expected_backup_interval_hours: number | null
  archived_at: string | null
  created_at: string
}

interface LastJobRow {
  id: string
  project_id: number
  status: string
  triggered_at: string
  completed_at: string | null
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
      SELECT p.id, p.default_storage_target_id, st.name AS target_name, p.backup_schedule,
             p.expected_backup_interval_hours, p.archived_at, p.created_at
      FROM projects p
      LEFT JOIN storage_targets st ON st.id = p.default_storage_target_id AND st.deleted_at IS NULL
      WHERE p.id IN (${placeholders})
      `,
    )
    .all(...projectIds) as ProjectBackupRow[]

  const projectRowMap = new Map<number, ProjectBackupRow>()
  for (const row of projectRows) {
    projectRowMap.set(row.id, row)
    result.set(row.id, {
      configured:
        row.default_storage_target_id !== null ||
        row.backup_schedule !== null ||
        row.expected_backup_interval_hours !== null,
      lastJobStatus: null,
      lastJobAt: null,
      nextScheduleRun: getNextCronRun(row.backup_schedule),
      defaultStorageTargetName: row.target_name ?? null,
      overdue: false,
      overdue_since: null,
      lastVerificationStatus: null,
      lastVerifiedAt: null,
    })
  }

  const jobRows = db
    .prepare(
      `
      SELECT id, project_id, status, triggered_at, completed_at
      FROM backup_jobs
      WHERE project_id IN (${placeholders})
      ORDER BY triggered_at DESC, id DESC
      `,
    )
    .all(...projectIds) as LastJobRow[]

  const lastSuccessMap = new Map<number, string>()
  const lastSuccessJobIdMap = new Map<number, string>()
  for (const row of jobRows) {
    const entry = result.get(row.project_id)
    if (entry && entry.lastJobStatus === null) {
      entry.lastJobStatus = row.status
      entry.lastJobAt = row.triggered_at
      entry.configured = true
    }
    if (row.status === 'success') {
      const successAt = row.completed_at ?? row.triggered_at
      const prevSuccessAt = lastSuccessMap.get(row.project_id)
      const prevJobId = lastSuccessJobIdMap.get(row.project_id)
      if (
        prevSuccessAt === undefined ||
        successAt > prevSuccessAt ||
        (successAt === prevSuccessAt && (prevJobId === undefined || row.id > prevJobId))
      ) {
        lastSuccessMap.set(row.project_id, successAt)
        lastSuccessJobIdMap.set(row.project_id, row.id)
      }
    }
  }

  const latestSuccessJobIds = Array.from(lastSuccessJobIdMap.values())
  if (latestSuccessJobIds.length > 0) {
    const jobPlaceholders = latestSuccessJobIds.map(() => '?').join(', ')
    const verificationRows = db
      .prepare(
        `
        SELECT backup_job_id, status, verified_at
        FROM backup_file_verifications
        WHERE backup_job_id IN (${jobPlaceholders})
        ORDER BY verified_at DESC, id DESC
        `,
      )
      .all(...latestSuccessJobIds) as Array<{
      backup_job_id: string
      status: 'success' | 'failed'
      verified_at: string
    }>

    const verificationByJobId = new Map<
      string,
      { status: 'success' | 'failed'; verified_at: string }
    >()
    for (const vRow of verificationRows) {
      if (!verificationByJobId.has(vRow.backup_job_id)) {
        verificationByJobId.set(vRow.backup_job_id, {
          status: vRow.status,
          verified_at: vRow.verified_at,
        })
      }
    }

    for (const [projectId, jobId] of lastSuccessJobIdMap.entries()) {
      const verification = verificationByJobId.get(jobId)
      const entry = result.get(projectId)
      if (entry && verification) {
        entry.lastVerificationStatus = verification.status
        entry.lastVerifiedAt = verification.verified_at
      }
    }
  }

  for (const [projectId, entry] of result.entries()) {
    const row = projectRowMap.get(projectId)
    if (!row) continue
    const overdueStatus = deriveBackupOverdue({
      archived: row.archived_at !== null,
      backupSchedule: row.backup_schedule,
      expectedBackupIntervalHours: row.expected_backup_interval_hours,
      lastSuccessAt: lastSuccessMap.get(projectId) ?? null,
      projectCreatedAt: row.created_at,
    })
    entry.overdue = overdueStatus.overdue
    entry.overdue_since = overdueStatus.overdue_since
  }

  return result
}
