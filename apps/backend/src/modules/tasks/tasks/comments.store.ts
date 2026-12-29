import { config } from '../../../config/index.js'
import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import type {
  CreateTaskCommentInput,
  TaskCommentRecord,
  UpdateTaskCommentInput,
} from './comments.schemas.js'
import { assertProjectNotArchived, getProjectMeta } from './project-guards.store.js'

export interface TaskCommentRow {
  id: number
  task_id: number
  author_user_id: string | null
  author_name: string
  agent_key_id: number | null
  agent_key_label: string | null
  body_markdown: string
  created_at: string
  updated_at: string
}

export interface CommentAuthorContext {
  userId: string | null
  authorName: string
  agentKeyId: number | null
  agentKeyLabel: string | null
}

export function mapTaskCommentRow(row: TaskCommentRow): TaskCommentRecord {
  return {
    id: row.id,
    taskId: row.task_id,
    authorUserId: row.author_user_id,
    authorName: row.author_name,
    agentKeyId: row.agent_key_id,
    agentKeyLabel: row.agent_key_label,
    bodyMarkdown: row.body_markdown,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function listTaskComments(taskId: number): TaskCommentRecord[] {
  const rows = db
    .prepare(
      `
      SELECT *
      FROM task_comments
      WHERE task_id = ?
      ORDER BY created_at ASC, id ASC
    `,
    )
    .all(taskId) as TaskCommentRow[]

  return rows.map(mapTaskCommentRow)
}

export function getCommentCountsByTaskIds(taskIds: number[]): Map<number, number> {
  const counts = new Map<number, number>()
  if (taskIds.length === 0) return counts

  const uniqueIds = [...new Set(taskIds)]
  const placeholders = uniqueIds.map(() => '?').join(', ')
  const rows = db
    .prepare(
      `
      SELECT task_id, COUNT(*) AS cnt
      FROM task_comments
      WHERE task_id IN (${placeholders})
      GROUP BY task_id
    `,
    )
    .all(...uniqueIds) as Array<{ task_id: number; cnt: number }>

  for (const row of rows) {
    counts.set(row.task_id, Number(row.cnt))
  }
  return counts
}

export function getCommentCountForTask(taskId: number): number {
  const row = db
    .prepare('SELECT COUNT(*) AS cnt FROM task_comments WHERE task_id = ?')
    .get(taskId) as { cnt: number }
  return Number(row.cnt)
}

function assertTaskProjectNotArchived(taskId: number, archivedMessage: string): void {
  const task = db.prepare('SELECT id, project_id FROM tasks WHERE id = ?').get(taskId) as
    { id: number; project_id: number } | undefined
  if (!task) {
    throw new AppError('Task not found', 404)
  }

  const project = getProjectMeta(task.project_id)
  assertProjectNotArchived(project, archivedMessage)
}

function getMutableComment(
  commentId: number,
  requesterUserId: string,
  archivedMessage: string,
  forbiddenMessage: string,
): TaskCommentRow {
  const existing = db.prepare('SELECT * FROM task_comments WHERE id = ?').get(commentId) as
    TaskCommentRow | undefined
  if (!existing) {
    throw new AppError('Comment not found', 404)
  }

  assertTaskProjectNotArchived(existing.task_id, archivedMessage)

  if (config.authMode === 'full' && existing.author_user_id !== requesterUserId) {
    throw new AppError(forbiddenMessage, 403)
  }

  return existing
}

export function createTaskComment(
  taskId: number,
  input: CreateTaskCommentInput,
  author: CommentAuthorContext,
): TaskCommentRecord {
  assertTaskProjectNotArchived(taskId, 'Cannot create comment in an archived project')

  const now = new Date().toISOString()
  const res = db
    .prepare(
      `
      INSERT INTO task_comments (
        task_id, author_user_id, author_name, agent_key_id, agent_key_label,
        body_markdown, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    )
    .run(
      taskId,
      author.userId,
      author.authorName,
      author.agentKeyId,
      author.agentKeyLabel,
      input.bodyMarkdown,
      now,
      now,
    )

  const created = db
    .prepare('SELECT * FROM task_comments WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as TaskCommentRow

  return mapTaskCommentRow(created)
}

export function updateTaskComment(
  commentId: number,
  input: UpdateTaskCommentInput,
  requesterUserId: string,
): TaskCommentRecord {
  getMutableComment(
    commentId,
    requesterUserId,
    'Cannot update comment in an archived project',
    'You can only edit your own comments',
  )

  const now = new Date().toISOString()
  db.prepare('UPDATE task_comments SET body_markdown = ?, updated_at = ? WHERE id = ?').run(
    input.bodyMarkdown,
    now,
    commentId,
  )

  const updated = db
    .prepare('SELECT * FROM task_comments WHERE id = ?')
    .get(commentId) as TaskCommentRow
  return mapTaskCommentRow(updated)
}

export function deleteTaskComment(commentId: number, requesterUserId: string): void {
  getMutableComment(
    commentId,
    requesterUserId,
    'Cannot delete comment in an archived project',
    'You can only delete your own comments',
  )

  db.prepare('DELETE FROM task_comments WHERE id = ?').run(commentId)
}
