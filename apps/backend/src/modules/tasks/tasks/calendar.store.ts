import { db } from '../../../db.js'
import type {
  CalendarMilestoneRecord,
  CalendarQuery,
  CalendarResponse,
} from './calendar.schemas.js'
import type { TaskWithProjectRow } from './tasks.domain.js'
import { hydrateTaskWithProjectRecord } from './tasks.store.js'
import { getCommentCountsByTaskIds } from './comments.store.js'

interface MilestoneWithProjectRow {
  id: number
  project_id: number
  name: string
  target_date: string | null
  state: 'open' | 'closed'
  created_at: string
  updated_at: string
  p_id: number
  p_name: string
  p_key: string
  p_emoji: string
}

export function getCalendarItems(query: CalendarQuery): CalendarResponse {
  const taskConditions = [
    't.archived_at IS NULL',
    'p.archived_at IS NULL',
    't.due_date IS NOT NULL',
    't.due_date >= ?',
    't.due_date <= ?',
  ]
  const taskParams: (string | number)[] = [query.from, query.to]

  if (!query.includeDone) {
    taskConditions.push("t.status != 'done'")
  }
  if (query.projectId !== undefined) {
    taskConditions.push('t.project_id = ?')
    taskParams.push(query.projectId)
  }

  const taskRows = db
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
      WHERE ${taskConditions.join(' AND ')}
      ORDER BY
        t.due_date ASC,
        CASE t.priority
          WHEN 'high' THEN 3
          WHEN 'medium' THEN 2
          WHEN 'low' THEN 1
          ELSE 0
        END DESC,
        t.task_number ASC
    `,
    )
    .all(...taskParams) as TaskWithProjectRow[]

  const milestoneConditions = [
    'p.archived_at IS NULL',
    'm.target_date IS NOT NULL',
    'm.target_date >= ?',
    'm.target_date <= ?',
  ]
  const milestoneParams: (string | number)[] = [query.from, query.to]

  if (query.projectId !== undefined) {
    milestoneConditions.push('m.project_id = ?')
    milestoneParams.push(query.projectId)
  }

  const milestoneRows = db
    .prepare(
      `
      SELECT
        m.id,
        m.project_id,
        m.name,
        m.target_date,
        m.state,
        m.created_at,
        m.updated_at,
        p.id AS p_id,
        p.name AS p_name,
        p.key AS p_key,
        p.emoji AS p_emoji
      FROM milestones m
      INNER JOIN projects p ON p.id = m.project_id
      WHERE ${milestoneConditions.join(' AND ')}
      ORDER BY m.target_date ASC, m.id ASC
    `,
    )
    .all(...milestoneParams) as MilestoneWithProjectRow[]

  const commentCounts = getCommentCountsByTaskIds(taskRows.map((row) => row.id))

  return {
    tasks: taskRows.map((row) => hydrateTaskWithProjectRecord(row, commentCounts.get(row.id) ?? 0)),
    milestones: milestoneRows.map((row): CalendarMilestoneRecord => ({
      id: row.id,
      projectId: row.project_id,
      name: row.name,
      targetDate: row.target_date,
      state: row.state,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      project: {
        id: row.p_id,
        name: row.p_name,
        key: row.p_key,
        emoji: row.p_emoji,
      },
    })),
  }
}
