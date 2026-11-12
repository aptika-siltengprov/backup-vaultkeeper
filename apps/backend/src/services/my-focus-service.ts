import { db } from '../db.js'
import { hydrateTaskRecord, type TaskRow } from './tasks-service.js'
import type { TaskWithProjectRecord } from '../types/tasks-schemas.js'

interface MyFocusJoinRow extends TaskRow {
  p_id: number
  p_name: string
  p_key: string
  p_emoji: string
  p_archived_at: string | null
}

export interface MyFocusResponse {
  today: string
  overdue: TaskWithProjectRecord[]
  inProgress: TaskWithProjectRecord[]
  dueNext7Days: TaskWithProjectRecord[]
}

function addDaysUtc(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(Date.UTC(year, month - 1, day + days))
  return d.toISOString().slice(0, 10)
}

export function getMyFocus(today: string): MyFocusResponse {
  const plus7Days = addDaysUtc(today, 7)

  const rows = db
    .prepare(
      `
      SELECT
        t.*,
        p.id AS p_id,
        p.name AS p_name,
        p.key AS p_key,
        p.emoji AS p_emoji,
        p.archived_at AS p_archived_at
      FROM tasks t
      INNER JOIN projects p ON p.id = t.project_id
      WHERE t.archived_at IS NULL
        AND p.archived_at IS NULL
        AND t.status != 'done'
      ORDER BY
        CASE t.priority
          WHEN 'high' THEN 3
          WHEN 'medium' THEN 2
          WHEN 'low' THEN 1
          ELSE 0
        END DESC,
        CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC,
        t.due_date ASC,
        t.task_number DESC
    `,
    )
    .all() as MyFocusJoinRow[]

  const overdue: TaskWithProjectRecord[] = []
  const inProgress: TaskWithProjectRecord[] = []
  const dueNext7Days: TaskWithProjectRecord[] = []

  for (const row of rows) {
    const hydrated: TaskWithProjectRecord = {
      ...hydrateTaskRecord(row, row.p_key),
      project: {
        id: row.p_id,
        name: row.p_name,
        key: row.p_key,
        emoji: row.p_emoji,
        archivedAt: row.p_archived_at,
      },
    }

    if (row.due_date !== null && row.due_date < today) {
      overdue.push(hydrated)
    } else if (row.status === 'in_progress' || row.status === 'testing') {
      inProgress.push(hydrated)
    } else if (
      (row.status === 'backlog' || row.status === 'todo') &&
      row.due_date !== null &&
      row.due_date >= today &&
      row.due_date <= plus7Days
    ) {
      dueNext7Days.push(hydrated)
    }
  }

  return {
    today,
    overdue,
    inProgress,
    dueNext7Days,
  }
}
