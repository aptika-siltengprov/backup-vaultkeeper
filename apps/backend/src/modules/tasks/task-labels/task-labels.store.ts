import { db } from '../../../db.js'
import { AppError } from '../../../utils/app-error.js'
import {
  TASK_LABEL_COLORS,
  type CreateTaskLabelInput,
  type TaskLabelColor,
  type TaskLabelRecord,
  type UpdateTaskLabelInput,
} from './task-labels.schemas.js'

interface TaskLabelRow {
  id: number
  name: string
  color: TaskLabelColor
  created_at: string
}

function mapTaskLabelRow(row: TaskLabelRow): TaskLabelRecord {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
  }
}

export function listTaskLabels(): TaskLabelRecord[] {
  const rows = db
    .prepare('SELECT id, name, color, created_at FROM task_labels ORDER BY name ASC, id ASC')
    .all() as TaskLabelRow[]
  return rows.map(mapTaskLabelRow)
}

export function createOrFindTaskLabel(input: CreateTaskLabelInput): {
  label: TaskLabelRecord
  created: boolean
} {
  return db.transaction(() => {
    const existing = db
      .prepare('SELECT id, name, color, created_at FROM task_labels WHERE name = ?')
      .get(input.name) as TaskLabelRow | undefined

    if (existing) {
      return { label: mapTaskLabelRow(existing), created: false }
    }

    let color: TaskLabelColor
    if (input.color) {
      color = input.color
    } else {
      const countRow = db.prepare('SELECT COUNT(*) AS count FROM task_labels').get() as {
        count: number
      }
      color = TASK_LABEL_COLORS[countRow.count % TASK_LABEL_COLORS.length]
    }

    const now = new Date().toISOString()
    const result = db
      .prepare('INSERT INTO task_labels (name, color, created_at) VALUES (?, ?, ?)')
      .run(input.name, color, now)

    const inserted = db
      .prepare('SELECT id, name, color, created_at FROM task_labels WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as TaskLabelRow

    return { label: mapTaskLabelRow(inserted), created: true }
  })()
}

export function updateTaskLabel(labelId: number, input: UpdateTaskLabelInput): TaskLabelRecord {
  const existing = db
    .prepare('SELECT id, name, color, created_at FROM task_labels WHERE id = ?')
    .get(labelId) as TaskLabelRow | undefined

  if (!existing) {
    throw new AppError('Task label not found', 404)
  }

  const nextName = input.name ?? existing.name
  const nextColor = input.color ?? existing.color

  if (input.name !== undefined) {
    const collision = db
      .prepare('SELECT id FROM task_labels WHERE name = ? AND id != ?')
      .get(nextName, labelId) as { id: number } | undefined

    if (collision) {
      throw new AppError('A task label with this name already exists', 409)
    }
  }

  db.prepare('UPDATE task_labels SET name = ?, color = ? WHERE id = ?').run(
    nextName,
    nextColor,
    labelId,
  )

  const updated = db
    .prepare('SELECT id, name, color, created_at FROM task_labels WHERE id = ?')
    .get(labelId) as TaskLabelRow

  return mapTaskLabelRow(updated)
}

export function deleteTaskLabel(labelId: number): void {
  const result = db.prepare('DELETE FROM task_labels WHERE id = ?').run(labelId)
  if (result.changes === 0) {
    throw new AppError('Task label not found', 404)
  }
}
