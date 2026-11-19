import { getNextCronRun } from './backup-summary.domain.js'

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

export interface DeriveBackupOverdueInput {
  archived: boolean
  backupSchedule: string | null
  expectedBackupIntervalHours: number | null
  lastSuccessAt: string | null
  projectCreatedAt: string | null
  now?: Date
}

export interface BackupOverdueStatus {
  overdue: boolean
  overdue_since: string | null
}

function getCronIntervalMs(expr: string, from: Date): number | null {
  const first = getNextCronRun(expr, from)
  if (!first) return null
  const second = getNextCronRun(expr, new Date(first))
  if (!second) return null
  const diff = Date.parse(second) - Date.parse(first)
  return diff > 0 ? diff : null
}

export function deriveBackupOverdue(input: DeriveBackupOverdueInput): BackupOverdueStatus {
  if (input.archived) {
    return { overdue: false, overdue_since: null }
  }

  const now = input.now ?? new Date()
  let intervalMs: number | null = null

  if (input.backupSchedule) {
    intervalMs = getCronIntervalMs(input.backupSchedule, now)
  } else if (
    input.expectedBackupIntervalHours !== null &&
    Number.isFinite(input.expectedBackupIntervalHours) &&
    input.expectedBackupIntervalHours > 0
  ) {
    intervalMs = input.expectedBackupIntervalHours * HOUR_MS
  }

  if (intervalMs === null) {
    return { overdue: false, overdue_since: null }
  }

  const referenceIso = input.lastSuccessAt ?? input.projectCreatedAt
  if (!referenceIso) {
    return { overdue: false, overdue_since: null }
  }

  const referenceMs = Date.parse(referenceIso)
  if (Number.isNaN(referenceMs)) {
    return { overdue: false, overdue_since: null }
  }

  const graceMs = Math.max(FIFTEEN_MINUTES_MS, intervalMs * 0.25)
  const deadlineMs = referenceMs + intervalMs + graceMs

  if (now.getTime() > deadlineMs) {
    return {
      overdue: true,
      overdue_since: new Date(deadlineMs).toISOString(),
    }
  }

  return { overdue: false, overdue_since: null }
}
