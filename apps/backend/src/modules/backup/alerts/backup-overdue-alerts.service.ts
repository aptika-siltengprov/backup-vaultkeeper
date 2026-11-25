import { config } from '../../../config/index.js'
import { listProjects } from '../../projects/index.js'
import { deriveBackupOverdue } from '../jobs/backup-overdue.domain.js'
import { emitBackupOverdueAlert } from './backup-alert-emitters.js'
import {
  clearBackupAlertState,
  getBackupAlertState,
  getLastSuccessAtMapForProjects,
  upsertBackupAlertState,
} from './backup-alert-state.store.js'

const HOUR_MS = 60 * 60 * 1000

function isWithinCooldown(lastSentAt: string, nowMs: number, cooldownMs: number): boolean {
  const lastSentMs = Date.parse(lastSentAt)
  return !Number.isNaN(lastSentMs) && nowMs - lastSentMs < cooldownMs
}

/**
 * Evaluates active non-archived Projects for Overdue Backup and emits
 * `backup_overdue` Backup Alerts deduplicated by persisted cooldown state.
 */
export function evaluateOverdueBackupAlerts(now: Date = new Date()): void {
  const projects = listProjects(false).filter(
    (p) => p.backupSchedule !== null || p.expectedBackupIntervalHours !== null,
  )
  if (projects.length === 0) return

  const lastSuccessAtByProject = getLastSuccessAtMapForProjects()
  const cooldownMs = config.backupAlertOverdueCooldownHours * HOUR_MS
  const nowMs = now.getTime()
  const nowIso = now.toISOString()

  for (const project of projects) {
    const status = deriveBackupOverdue({
      archived: false,
      backupSchedule: project.backupSchedule,
      expectedBackupIntervalHours: project.expectedBackupIntervalHours,
      lastSuccessAt: lastSuccessAtByProject.get(project.id) ?? null,
      projectCreatedAt: project.createdAt,
      now,
    })

    if (!status.overdue || !status.overdue_since) {
      clearBackupAlertState(project.id, 'overdue')
      continue
    }

    const existing = getBackupAlertState(project.id, 'overdue')
    if (existing && isWithinCooldown(existing.last_sent_at, nowMs, cooldownMs)) {
      continue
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
