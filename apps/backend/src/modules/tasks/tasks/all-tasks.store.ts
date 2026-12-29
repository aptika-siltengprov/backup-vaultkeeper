import { db } from '../../../db.js'
import type { TaskWithProjectRow } from './tasks.domain.js'
import type { TaskWithProjectRecord } from './tasks.schemas.js'
import { hydrateTaskWithProjectRecord } from './tasks.store.js'
import { getCommentCountsByTaskIds } from './comments.store.js'

export function listAllActiveTasks(): TaskWithProjectRecord[] {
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
      ORDER BY
        CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC,
        t.due_date ASC,
        CASE t.priority
          WHEN 'high' THEN 3
          WHEN 'medium' THEN 2
          WHEN 'low' THEN 1
          ELSE 0
        END DESC,
        t.task_number DESC
    `,
    )
    .all() as TaskWithProjectRow[]

  const commentCounts = getCommentCountsByTaskIds(rows.map((row) => row.id))
  return rows.map((row) => hydrateTaskWithProjectRecord(row, commentCounts.get(row.id) ?? 0))
}
