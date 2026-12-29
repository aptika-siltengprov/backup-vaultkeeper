import { db } from '../../../db.js'
import type { TaskWithProjectRecord } from './tasks.schemas.js'
import {
  type TaskWithProjectRow,
  hydrateTaskWithProjectRecord,
  getProjectMeta,
  assertProjectNotArchived,
} from './tasks.store.js'
import { getCommentCountsByTaskIds } from './comments.store.js'

export function archiveDoneTasks(projectId: number): { archivedCount: number } {
  const project = getProjectMeta(projectId)
  assertProjectNotArchived(project, 'Cannot archive tasks in an archived project')

  const now = new Date().toISOString()
  const result = db
    .prepare(
      `
      UPDATE tasks
      SET archived_at = ?, updated_at = ?
      WHERE project_id = ? AND status = 'done' AND archived_at IS NULL
    `,
    )
    .run(now, now, projectId)

  return { archivedCount: result.changes }
}

export function listArchivedTasks(projectId?: number): TaskWithProjectRecord[] {
  const whereClause =
    projectId !== undefined
      ? 'WHERE t.archived_at IS NOT NULL AND t.project_id = ?'
      : 'WHERE t.archived_at IS NOT NULL'
  const params = projectId !== undefined ? [projectId] : []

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
      ${whereClause}
      ORDER BY t.archived_at DESC, t.id DESC
    `,
    )
    .all(...params) as TaskWithProjectRow[]

  const commentCounts = getCommentCountsByTaskIds(rows.map((row) => row.id))
  return rows.map((row) => hydrateTaskWithProjectRecord(row, commentCounts.get(row.id) ?? 0))
}
