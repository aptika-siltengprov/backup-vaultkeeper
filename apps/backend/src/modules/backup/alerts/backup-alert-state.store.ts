import { db } from '../../../db.js'

export type BackupAlertStateType = 'overdue'

export interface BackupAlertStateRow {
  project_id: number
  alert_type: BackupAlertStateType
  last_sent_at: string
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

export function getLastSuccessAtMapForProjects(): Map<number, string> {
  const rows = db
    .prepare(
      `
      SELECT project_id, MAX(COALESCE(completed_at, triggered_at)) AS last_success_at
      FROM backup_jobs
      WHERE status = 'success'
      GROUP BY project_id
      `,
    )
    .all() as Array<{ project_id: number; last_success_at: string | null }>

  const result = new Map<number, string>()
  for (const row of rows) {
    if (row.last_success_at) {
      result.set(row.project_id, row.last_success_at)
    }
  }
  return result
}
