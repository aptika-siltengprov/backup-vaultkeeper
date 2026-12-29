import type { TaskWithProjectRecord } from '../tasks/tasks.schemas.js'
import type { TaskWithProjectRow } from '../tasks/tasks.domain.js'
import { hydrateTaskWithProjectRecord } from '../tasks/tasks.store.js'
import type { MyFocusResponse } from './my-focus.schemas.js'

export function addDaysUtc(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(Date.UTC(year, month - 1, day + days))
  return d.toISOString().slice(0, 10)
}

export function partitionMyFocusTasks(
  today: string,
  rows: TaskWithProjectRow[],
  commentCounts: Map<number, number> = new Map(),
): MyFocusResponse {
  const plus7Days = addDaysUtc(today, 7)

  const overdue: TaskWithProjectRecord[] = []
  const inProgress: TaskWithProjectRecord[] = []
  const dueNext7Days: TaskWithProjectRecord[] = []

  for (const row of rows) {
    const commentCount = commentCounts.get(row.id) ?? 0
    if (row.due_date !== null && row.due_date < today) {
      overdue.push(hydrateTaskWithProjectRecord(row, commentCount))
    } else if (row.status === 'in_progress' || row.status === 'testing') {
      inProgress.push(hydrateTaskWithProjectRecord(row, commentCount))
    } else if (
      (row.status === 'backlog' || row.status === 'todo') &&
      row.due_date !== null &&
      row.due_date >= today &&
      row.due_date <= plus7Days
    ) {
      dueNext7Days.push(hydrateTaskWithProjectRecord(row, commentCount))
    }
  }

  return {
    today,
    overdue,
    inProgress,
    dueNext7Days,
  }
}
