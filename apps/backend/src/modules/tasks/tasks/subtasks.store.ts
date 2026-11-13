import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import type { CreateSubtaskInput, SubtaskRecord, UpdateSubtaskInput } from './tasks.schemas.js'
import { type SubtaskRow, mapSubtaskRow } from './tasks.domain.js'
import { getProjectMeta, assertProjectNotArchived } from './tasks.store.js'

function getMutableSubtask(subtaskId: number, archivedMessage: string): SubtaskRow {
  const existing = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(subtaskId) as
    SubtaskRow | undefined
  if (!existing) {
    throw new AppError('Subtask not found', 404)
  }

  const task = db.prepare('SELECT id, project_id FROM tasks WHERE id = ?').get(existing.task_id) as
    { id: number; project_id: number } | undefined
  if (!task) {
    throw new AppError('Task not found', 404)
  }

  const project = getProjectMeta(task.project_id)
  assertProjectNotArchived(project, archivedMessage)

  return existing
}

export function createSubtask(taskId: number, input: CreateSubtaskInput): SubtaskRecord {
  const task = db.prepare('SELECT id, project_id FROM tasks WHERE id = ?').get(taskId) as
    { id: number; project_id: number } | undefined
  if (!task) {
    throw new AppError('Task not found', 404)
  }

  const project = getProjectMeta(task.project_id)
  assertProjectNotArchived(project, 'Cannot create subtask in an archived project')

  const created = db.transaction(() => {
    const posRow = db
      .prepare('SELECT COALESCE(MAX(position) + 1, 0) AS next_pos FROM subtasks WHERE task_id = ?')
      .get(taskId) as { next_pos: number }

    const now = new Date().toISOString()
    const res = db
      .prepare(
        `
        INSERT INTO subtasks (task_id, title, is_done, position, created_at, updated_at)
        VALUES (?, ?, 0, ?, ?, ?)
      `,
      )
      .run(taskId, input.title, posRow.next_pos, now, now)

    return db
      .prepare('SELECT * FROM subtasks WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as SubtaskRow
  })()

  return mapSubtaskRow(created)
}

export function updateSubtask(subtaskId: number, input: UpdateSubtaskInput): SubtaskRecord {
  const existing = getMutableSubtask(subtaskId, 'Cannot update subtask in an archived project')

  const nextTitle = input.title ?? existing.title
  const nextIsDone = input.isDone !== undefined ? (input.isDone ? 1 : 0) : existing.is_done
  const now = new Date().toISOString()

  db.prepare('UPDATE subtasks SET title = ?, is_done = ?, updated_at = ? WHERE id = ?').run(
    nextTitle,
    nextIsDone,
    now,
    subtaskId,
  )

  const updated = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(subtaskId) as SubtaskRow
  return mapSubtaskRow(updated)
}

export function deleteSubtask(subtaskId: number): void {
  getMutableSubtask(subtaskId, 'Cannot delete subtask in an archived project')

  db.prepare('DELETE FROM subtasks WHERE id = ?').run(subtaskId)
}
