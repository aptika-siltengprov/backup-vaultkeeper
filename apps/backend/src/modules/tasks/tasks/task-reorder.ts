import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import type { ReorderTasksInput, TaskStatus } from './tasks.schemas.js'
import { getProjectMeta, assertProjectNotArchived } from './tasks.store.js'

function reindexColumn(
  projectId: number,
  status: TaskStatus,
  taskIds: number[],
  now: string,
): void {
  const uniqueIds = [...new Set(taskIds)]
  if (uniqueIds.length !== taskIds.length) {
    throw new AppError('Duplicate task IDs in reorder payload', 400)
  }
  if (uniqueIds.length === 0) return

  const placeholders = uniqueIds.map(() => '?').join(', ')
  const found = db
    .prepare(
      `
      SELECT id FROM tasks
      WHERE project_id = ? AND archived_at IS NULL AND id IN (${placeholders})
    `,
    )
    .all(projectId, ...uniqueIds) as { id: number }[]

  if (found.length !== uniqueIds.length) {
    throw new AppError('One or more tasks do not exist in this active project', 400)
  }

  const updateStmt = db.prepare(
    'UPDATE tasks SET status = ?, position = ?, updated_at = ? WHERE id = ? AND project_id = ?',
  )
  uniqueIds.forEach((taskId, index) => {
    updateStmt.run(status, index, now, taskId, projectId)
  })
}

export function reorderTasks(projectId: number, input: ReorderTasksInput): { ok: true } {
  const project = getProjectMeta(projectId)
  assertProjectNotArchived(project, 'Cannot reorder tasks in an archived project')

  const now = new Date().toISOString()
  db.transaction(() => {
    reindexColumn(projectId, input.status, input.taskIds, now)
    if (input.sourceStatus !== undefined && input.sourceTaskIds !== undefined) {
      if (input.sourceStatus !== input.status) {
        reindexColumn(projectId, input.sourceStatus, input.sourceTaskIds, now)
      }
    }
  })()

  return { ok: true }
}
