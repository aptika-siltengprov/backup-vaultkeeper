import { db } from '../../../db.js'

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

function parseCronField(field: string, min: number, max: number): Set<number> | null {
  const values = new Set<number>()
  for (const part of field.split(',')) {
    const [rangePart, stepPart] = part.split('/')
    const step = stepPart ? Number(stepPart) : 1
    if (!Number.isInteger(step) || step <= 0) return null

    let start = min
    let end = max
    if (rangePart !== '*') {
      if (rangePart.includes('-')) {
        const [a, b] = rangePart.split('-').map(Number)
        if (!Number.isInteger(a) || !Number.isInteger(b) || a < min || b > max || a > b) {
          return null
        }
        start = a
        end = b
      } else {
        const val = Number(rangePart)
        if (!Number.isInteger(val) || val < min || val > max) return null
        start = val
        end = stepPart ? max : val
      }
    }

    for (let v = start; v <= end; v += step) {
      values.add(v)
    }
  }
  return values.size > 0 ? values : null
}

function getNextCronRun(expr: string | null, from = new Date()): string | null {
  if (!expr) return null
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5) return null

  const minutes = parseCronField(parts[0], 0, 59)
  const hours = parseCronField(parts[1], 0, 23)
  const doms = parseCronField(parts[2], 1, 31)
  const months = parseCronField(parts[3], 1, 12)
  const dows = parseCronField(parts[4], 0, 6)
  if (!minutes || !hours || !doms || !months || !dows) return null

  const cursor = new Date(from.getTime())
  cursor.setUTCSeconds(0, 0)
  cursor.setUTCMinutes(cursor.getUTCMinutes() + 1)

  const limit = 366 * 24 * 60
  for (let i = 0; i < limit; i++) {
    if (
      months.has(cursor.getUTCMonth() + 1) &&
      doms.has(cursor.getUTCDate()) &&
      dows.has(cursor.getUTCDay()) &&
      hours.has(cursor.getUTCHours()) &&
      minutes.has(cursor.getUTCMinutes())
    ) {
      return cursor.toISOString()
    }
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1)
  }
  return null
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
