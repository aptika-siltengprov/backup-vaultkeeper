import { db } from '../../../db.js'

export interface TasksProjectSummary {
  activeCount: number
  overdueCount: number
  inProgressCount: number
  nextMilestone: {
    id: number
    title: string
    dueDate: string | null
  } | null
}

interface TaskAggRow {
  project_id: number
  active_count: number
  overdue_count: number
  in_progress_count: number
}

interface MilestoneRow {
  id: number
  project_id: number
  name: string
  target_date: string | null
}

export function getTasksSummariesByProjectIds(
  projectIds: number[],
): Map<number, TasksProjectSummary> {
  const result = new Map<number, TasksProjectSummary>()
  if (projectIds.length === 0) return result

  for (const id of projectIds) {
    result.set(id, {
      activeCount: 0,
      overdueCount: 0,
      inProgressCount: 0,
      nextMilestone: null,
    })
  }

  const placeholders = projectIds.map(() => '?').join(', ')
  const today = new Date().toISOString().slice(0, 10)

  const taskRows = db
    .prepare(
      `
      SELECT
        project_id,
        SUM(CASE WHEN status != 'done' THEN 1 ELSE 0 END) AS active_count,
        SUM(CASE WHEN status != 'done' AND due_date IS NOT NULL AND due_date < ? THEN 1 ELSE 0 END) AS overdue_count,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count
      FROM tasks
      WHERE archived_at IS NULL AND project_id IN (${placeholders})
      GROUP BY project_id
      `,
    )
    .all(today, ...projectIds) as TaskAggRow[]

  for (const row of taskRows) {
    const entry = result.get(row.project_id)
    if (entry) {
      entry.activeCount = row.active_count ?? 0
      entry.overdueCount = row.overdue_count ?? 0
      entry.inProgressCount = row.in_progress_count ?? 0
    }
  }

  const milestoneRows = db
    .prepare(
      `
      SELECT id, project_id, name, target_date
      FROM milestones
      WHERE state = 'open' AND project_id IN (${placeholders})
      ORDER BY CASE WHEN target_date IS NULL THEN 1 ELSE 0 END, target_date ASC, id ASC
      `,
    )
    .all(...projectIds) as MilestoneRow[]

  for (const row of milestoneRows) {
    const entry = result.get(row.project_id)
    if (entry && entry.nextMilestone === null) {
      entry.nextMilestone = {
        id: row.id,
        title: row.name,
        dueDate: row.target_date,
      }
    }
  }

  return result
}
