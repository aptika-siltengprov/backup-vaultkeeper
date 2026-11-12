import { db } from '../db.js'
import { AppError } from '../utils/app-error.js'
import type {
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  SubtaskRecord,
  TaskDetailRecord,
  TaskLabelSummary,
  TaskMilestoneSummary,
  TaskPriority,
  TaskRecord,
  TaskWithProjectRecord,
  TaskStatus,
  TaskType,
  UpdateTaskInput,
  UpdateSubtaskInput,
} from '../types/tasks-schemas.js'
export interface TaskRow {
  id: number
  project_id: number
  task_number: number
  title: string
  description_markdown: string
  status: TaskStatus
  priority: TaskPriority
  type: TaskType
  due_date: string | null
  milestone_id: number | null
  link: string
  position: number
  archived_at: string | null
  created_at: string
  updated_at: string
}

interface ProjectMetaRow {
  id: number
  name: string
  key: string
  emoji: string
  archived_at: string | null
}

function getProjectMeta(projectId: number): ProjectMetaRow {
  const row = db
    .prepare('SELECT id, name, key, emoji, archived_at FROM projects WHERE id = ?')
    .get(projectId) as ProjectMetaRow | undefined
  if (!row) {
    throw new AppError('Project not found', 404)
  }
  return row
}

function assertProjectNotArchived(project: ProjectMetaRow, message: string): void {
  if (project.archived_at !== null) {
    throw new AppError(message, 400)
  }
}

function validateMilestoneForProject(milestoneId: number, projectId: number): TaskMilestoneSummary {
  const row = db
    .prepare('SELECT id, project_id, name, state, target_date FROM milestones WHERE id = ?')
    .get(milestoneId) as
    | {
        id: number
        project_id: number
        name: string
        state: 'open' | 'closed'
        target_date: string | null
      }
    | undefined

  if (!row || row.project_id !== projectId) {
    throw new AppError('Milestone not found for this project', 400)
  }

  return {
    id: row.id,
    name: row.name,
    state: row.state,
    targetDate: row.target_date,
  }
}

function validateLabels(labelIds: number[]): TaskLabelSummary[] {
  const uniqueIds = [...new Set(labelIds)]
  if (uniqueIds.length === 0) return []

  const placeholders = uniqueIds.map(() => '?').join(', ')
  const rows = db
    .prepare(
      `SELECT id, name, color FROM task_labels WHERE id IN (${placeholders}) ORDER BY name ASC`,
    )
    .all(...uniqueIds) as TaskLabelSummary[]

  if (rows.length !== uniqueIds.length) {
    throw new AppError('One or more task labels do not exist', 400)
  }
  return rows
}

export function hydrateTaskRecord(row: TaskRow, projectKey: string): TaskRecord {
  const labels = db
    .prepare(
      `
      SELECT tl.id, tl.name, tl.color
      FROM task_labels tl
      INNER JOIN task_label_assignments tla ON tla.label_id = tl.id
      WHERE tla.task_id = ?
      ORDER BY tl.name ASC
    `,
    )
    .all(row.id) as TaskLabelSummary[]

  let milestone: TaskMilestoneSummary | null = null
  if (row.milestone_id !== null) {
    const mRow = db
      .prepare('SELECT id, name, state, target_date FROM milestones WHERE id = ?')
      .get(row.milestone_id) as
      { id: number; name: string; state: 'open' | 'closed'; target_date: string | null } | undefined
    if (mRow) {
      milestone = {
        id: mRow.id,
        name: mRow.name,
        state: mRow.state,
        targetDate: mRow.target_date,
      }
    }
  }

  const counts = db
    .prepare(
      `
      SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN is_done = 1 THEN 1 ELSE 0 END), 0) AS completed
      FROM subtasks
      WHERE task_id = ?
    `,
    )
    .get(row.id) as { total: number; completed: number }

  return {
    id: row.id,
    projectId: row.project_id,
    taskNumber: row.task_number,
    taskKey: `${projectKey}-${row.task_number}`,
    title: row.title,
    descriptionMarkdown: row.description_markdown,
    status: row.status,
    priority: row.priority,
    type: row.type,
    dueDate: row.due_date,
    milestoneId: row.milestone_id,
    link: row.link,
    position: row.position,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    labels,
    milestone,
    subtaskCounts: {
      completed: Number(counts.completed),
      total: Number(counts.total),
    },
  }
}

export function createTask(projectId: number, input: CreateTaskInput): TaskRecord {
  const project = getProjectMeta(projectId)
  assertProjectNotArchived(project, 'Cannot create task in an archived project')

  const status: TaskStatus = input.status ?? 'todo'
  const priority: TaskPriority = input.priority ?? 'none'
  const type: TaskType = input.type ?? 'feature'
  const descriptionMarkdown = input.descriptionMarkdown ?? ''
  const dueDate = input.dueDate ?? null
  const milestoneId = input.milestoneId ?? null
  const link = input.link ?? ''
  const labelIds = input.labelIds ? [...new Set(input.labelIds)] : []

  const createdRow = db.transaction(() => {
    if (milestoneId !== null) {
      validateMilestoneForProject(milestoneId, projectId)
    }
    if (labelIds.length > 0) {
      validateLabels(labelIds)
    }

    db.prepare('UPDATE projects SET task_seq = task_seq + 1 WHERE id = ?').run(projectId)
    const seqRow = db.prepare('SELECT task_seq FROM projects WHERE id = ?').get(projectId) as {
      task_seq: number
    }
    const taskNumber = seqRow.task_seq

    const posRow = db
      .prepare(
        `
        SELECT COALESCE(MAX(position) + 1, 0) AS next_pos
        FROM tasks
        WHERE project_id = ? AND status = ? AND archived_at IS NULL
      `,
      )
      .get(projectId, status) as { next_pos: number }

    const now = new Date().toISOString()
    const insertResult = db
      .prepare(
        `
        INSERT INTO tasks (
          project_id, task_number, title, description_markdown,
          status, priority, type, due_date, milestone_id, link,
          position, archived_at, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
      `,
      )
      .run(
        projectId,
        taskNumber,
        input.title,
        descriptionMarkdown,
        status,
        priority,
        type,
        dueDate,
        milestoneId,
        link,
        posRow.next_pos,
        now,
        now,
      )

    const taskId = Number(insertResult.lastInsertRowid)
    if (labelIds.length > 0) {
      const insertLabel = db.prepare(
        'INSERT INTO task_label_assignments (task_id, label_id) VALUES (?, ?)',
      )
      for (const labelId of labelIds) {
        insertLabel.run(taskId, labelId)
      }
    }

    return db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow
  })()

  return hydrateTaskRecord(createdRow, project.key)
}

export function listTasksForProject(projectId: number, archived = false): TaskRecord[] {
  const project = getProjectMeta(projectId)
  const archiveFilter = archived ? 'archived_at IS NOT NULL' : 'archived_at IS NULL'
  const rows = db
    .prepare(
      `
      SELECT * FROM tasks
      WHERE project_id = ? AND ${archiveFilter}
      ORDER BY position ASC, id ASC
    `,
    )
    .all(projectId) as TaskRow[]

  return rows.map((row) => hydrateTaskRecord(row, project.key))
}

interface SubtaskRow {
  id: number
  task_id: number
  title: string
  is_done: number
  position: number
  created_at: string
  updated_at: string
}

function mapSubtaskRow(row: SubtaskRow): SubtaskRecord {
  return {
    id: row.id,
    taskId: row.task_id,
    title: row.title,
    isDone: row.is_done === 1,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function getTaskByIdOrKey(taskIdOrKey: string): TaskDetailRecord {
  let row: TaskRow | undefined
  let project: ProjectMetaRow | undefined

  if (/^\d+$/.test(taskIdOrKey)) {
    const id = Number(taskIdOrKey)
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new AppError('Invalid task ID', 400)
    }
    row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined
    if (row) {
      project = getProjectMeta(row.project_id)
    }
  } else {
    const match = /^([A-Z][A-Z0-9]{1,5})-(\d+)$/.exec(taskIdOrKey)
    if (!match) {
      throw new AppError('Invalid task ID or key', 400)
    }
    const [, key, numStr] = match
    const taskNumber = Number(numStr)
    if (!Number.isSafeInteger(taskNumber) || taskNumber <= 0) {
      throw new AppError('Invalid task key', 400)
    }
    const projRow = db
      .prepare('SELECT id, name, key, emoji, archived_at FROM projects WHERE key = ?')
      .get(key) as ProjectMetaRow | undefined
    if (projRow) {
      project = projRow
      row = db
        .prepare('SELECT * FROM tasks WHERE project_id = ? AND task_number = ?')
        .get(projRow.id, taskNumber) as TaskRow | undefined
    }
  }

  if (!row || !project) {
    throw new AppError('Task not found', 404)
  }

  const base = hydrateTaskRecord(row, project.key)
  const subtaskRows = db
    .prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC, id ASC')
    .all(row.id) as SubtaskRow[]

  return {
    ...base,
    subtasks: subtaskRows.map(mapSubtaskRow),
    project: {
      id: project.id,
      name: project.name,
      key: project.key,
      emoji: project.emoji,
      archivedAt: project.archived_at,
    },
  }
}

export function updateTask(taskId: number, input: UpdateTaskInput): TaskRecord {
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow | undefined
  if (!existing) {
    throw new AppError('Task not found', 404)
  }

  const project = getProjectMeta(existing.project_id)
  assertProjectNotArchived(project, 'Cannot update task in an archived project')

  const now = new Date().toISOString()
  const nextTitle = input.title ?? existing.title
  const nextDescription = input.descriptionMarkdown ?? existing.description_markdown
  const nextStatus = input.status ?? existing.status
  const nextPriority = input.priority ?? existing.priority
  const nextType = input.type ?? existing.type
  const nextDueDate = input.dueDate !== undefined ? input.dueDate : existing.due_date
  const nextMilestoneId =
    input.milestoneId !== undefined ? input.milestoneId : existing.milestone_id
  const nextLink = input.link ?? existing.link

  let nextArchivedAt = existing.archived_at
  if (input.archived === true) {
    nextArchivedAt = existing.archived_at ?? now
  } else if (input.archived === false) {
    nextArchivedAt = null
  }

  const statusChanged = input.status !== undefined && input.status !== existing.status
  const unarchived = input.archived === false && existing.archived_at !== null

  const updatedRow = db.transaction(() => {
    if (input.milestoneId !== undefined && input.milestoneId !== null) {
      validateMilestoneForProject(input.milestoneId, existing.project_id)
    }

    let nextPosition = existing.position
    if ((statusChanged || unarchived) && nextArchivedAt === null) {
      const posRow = db
        .prepare(
          `
          SELECT COALESCE(MAX(position) + 1, 0) AS next_pos
          FROM tasks
          WHERE project_id = ? AND status = ? AND archived_at IS NULL AND id != ?
        `,
        )
        .get(existing.project_id, nextStatus, taskId) as { next_pos: number }
      nextPosition = posRow.next_pos
    }

    db.prepare(
      `
      UPDATE tasks
      SET title = ?,
          description_markdown = ?,
          status = ?,
          priority = ?,
          type = ?,
          due_date = ?,
          milestone_id = ?,
          link = ?,
          position = ?,
          archived_at = ?,
          updated_at = ?
      WHERE id = ?
    `,
    ).run(
      nextTitle,
      nextDescription,
      nextStatus,
      nextPriority,
      nextType,
      nextDueDate,
      nextMilestoneId,
      nextLink,
      nextPosition,
      nextArchivedAt,
      now,
      taskId,
    )

    if (input.labelIds !== undefined) {
      const uniqueLabels = [...new Set(input.labelIds)]
      if (uniqueLabels.length > 0) {
        validateLabels(uniqueLabels)
      }
      db.prepare('DELETE FROM task_label_assignments WHERE task_id = ?').run(taskId)
      if (uniqueLabels.length > 0) {
        const insertLabel = db.prepare(
          'INSERT INTO task_label_assignments (task_id, label_id) VALUES (?, ?)',
        )
        for (const labelId of uniqueLabels) {
          insertLabel.run(taskId, labelId)
        }
      }
    }

    return db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as TaskRow
  })()

  return hydrateTaskRecord(updatedRow, project.key)
}

export function deleteTask(taskId: number): void {
  const existing = db.prepare('SELECT id, project_id FROM tasks WHERE id = ?').get(taskId) as
    { id: number; project_id: number } | undefined
  if (!existing) {
    throw new AppError('Task not found', 404)
  }

  const project = getProjectMeta(existing.project_id)
  assertProjectNotArchived(project, 'Cannot delete task in an archived project')

  db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId)
}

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

export interface TaskWithProjectRow extends TaskRow {
  p_id: number
  p_name: string
  p_key: string
  p_emoji: string
  p_archived_at: string | null
}

export function hydrateTaskWithProjectRecord(row: TaskWithProjectRow): TaskWithProjectRecord {
  return {
    ...hydrateTaskRecord(row, row.p_key),
    project: {
      id: row.p_id,
      name: row.p_name,
      key: row.p_key,
      emoji: row.p_emoji,
      archivedAt: row.p_archived_at,
    },
  }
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

  return rows.map(hydrateTaskWithProjectRecord)
}
