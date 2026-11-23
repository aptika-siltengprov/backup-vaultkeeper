import { getNextCronRun } from './backup-summary.domain.js'

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000
const SIX_HOURS_MS = 6 * 60 * 60 * 1000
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

export function deriveBackupOverdue(input: DeriveBackupOverdueInput): BackupOverdueStatus {
  if (input.archived) {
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

  const now = input.now ?? new Date()
  let deadlineMs: number | null = null

  if (input.backupSchedule) {
    const nextRunIso = getNextCronRun(input.backupSchedule, new Date(referenceMs))
    if (nextRunIso) {
      const nextRunMs = Date.parse(nextRunIso)
      const gapMs = Math.max(0, nextRunMs - referenceMs)
      const graceMs = Math.max(FIFTEEN_MINUTES_MS, Math.min(SIX_HOURS_MS, gapMs * 0.25))
      deadlineMs = nextRunMs + graceMs
    }
  } else if (
    input.expectedBackupIntervalHours !== null &&
    Number.isFinite(input.expectedBackupIntervalHours) &&
    input.expectedBackupIntervalHours > 0
  ) {
    const intervalMs = input.expectedBackupIntervalHours * HOUR_MS
    const graceMs = Math.max(FIFTEEN_MINUTES_MS, intervalMs * 0.25)
    deadlineMs = referenceMs + intervalMs + graceMs
  }

  if (deadlineMs === null) {
    return { overdue: false, overdue_since: null }
  }

  if (now.getTime() > deadlineMs) {
    return {
      overdue: true,
      overdue_since: new Date(deadlineMs).toISOString(),
    }
  }

  return { overdue: false, overdue_since: null }
}
