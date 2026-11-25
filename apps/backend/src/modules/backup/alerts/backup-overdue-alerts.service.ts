import { config } from '../../../config/index.js'
import { deriveBackupOverdue } from '../jobs/backup-overdue.domain.js'
import { emitBackupOverdueAlert } from './backup-alert-emitters.js'
import {
  clearBackupAlertState,
  getBackupAlertState,
  listOverdueEvaluableProjects,
  upsertBackupAlertState,
} from './backup-alert-state.store.js'

const HOUR_MS = 60 * 60 * 1000

/**
 * Evaluates active non-archived Projects for Overdue Backup and emits
 * `backup_overdue` Backup Alerts deduplicated by persisted cooldown state.
 */
export function evaluateOverdueBackupAlerts(now: Date = new Date()): void {
  const projects = listOverdueEvaluableProjects()
  const cooldownMs = config.backupAlertOverdueCooldownHours * HOUR_MS
  const nowMs = now.getTime()
  const nowIso = now.toISOString()

  for (const project of projects) {
    const status = deriveBackupOverdue({
      archived: false,
      backupSchedule: project.backup_schedule,
      expectedBackupIntervalHours: project.expected_backup_interval_hours,
      lastSuccessAt: project.last_success_at,
      projectCreatedAt: project.created_at,
      now,
    })

    if (!status.overdue || !status.overdue_since) {
      clearBackupAlertState(project.id, 'overdue')
      continue
    }

    const existing = getBackupAlertState(project.id, 'overdue')
    if (existing) {
      const lastSentMs = Date.parse(existing.last_sent_at)
      if (!Number.isNaN(lastSentMs) && nowMs - lastSentMs < cooldownMs) {
        continue
      }
    }

    upsertBackupAlertState(project.id, 'overdue', nowIso)
    emitBackupOverdueAlert({
      project: { id: project.id, name: project.name, key: project.key },
      overdueSince: status.overdue_since,
    })
  }
}

export function clearOverdueAlertState(projectId: number): void {
  clearBackupAlertState(projectId, 'overdue')
}
