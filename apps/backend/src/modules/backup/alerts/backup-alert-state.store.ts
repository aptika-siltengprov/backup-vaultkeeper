import { db } from '../../../db.js'

export type BackupAlertStateType = 'overdue'

export interface BackupAlertStateRow {
  project_id: number
  alert_type: BackupAlertStateType
  last_sent_at: string
}

export interface OverdueEvaluableProject {
  id: number
  name: string
  key: string
  backup_schedule: string | null
  expected_backup_interval_hours: number | null
  created_at: string
  last_success_at: string | null
}

export function getBackupAlertState(
  projectId: number,
  alertType: BackupAlertStateType,
): BackupAlertStateRow | undefined {
  return db
    .prepare(
      'SELECT project_id, alert_type, last_sent_at FROM backup_alert_state WHERE project_id = ? AND alert_type = ?',
    )
    .get(projectId, alertType) as BackupAlertStateRow | undefined
}

export function upsertBackupAlertState(
  projectId: number,
  alertType: BackupAlertStateType,
  lastSentAt: string,
): void {
  db.prepare(
    `INSERT INTO backup_alert_state (project_id, alert_type, last_sent_at)
     VALUES (?, ?, ?)
     ON CONFLICT(project_id, alert_type) DO UPDATE SET last_sent_at = excluded.last_sent_at`,
  ).run(projectId, alertType, lastSentAt)
}

export function clearBackupAlertState(projectId: number, alertType: BackupAlertStateType): void {
  db.prepare('DELETE FROM backup_alert_state WHERE project_id = ? AND alert_type = ?').run(
    projectId,
    alertType,
  )
}

export function listOverdueEvaluableProjects(): OverdueEvaluableProject[] {
  return db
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
    .all() as OverdueEvaluableProject[]
}
