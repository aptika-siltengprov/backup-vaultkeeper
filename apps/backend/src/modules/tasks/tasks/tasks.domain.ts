import type {
  SubtaskCounts,
  SubtaskRecord,
  TaskPriority,
  TaskStatus,
  TaskType,
} from './tasks.schemas.js'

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

export interface ProjectMetaRow {
  id: number
  name: string
  key: string
  emoji: string
  archived_at: string | null
}

export interface SubtaskRow {
  id: number
  task_id: number
  title: string
  is_done: number
  position: number
  created_at: string
  updated_at: string
}

export interface TaskWithProjectRow extends TaskRow {
  p_id: number
  p_name: string
  p_key: string
  p_emoji: string
  p_archived_at: string | null
}

export function formatTaskKey(projectKey: string, taskNumber: number): string {
  return `${projectKey}-${taskNumber}`
}

export function mapSubtaskRow(row: SubtaskRow): SubtaskRecord {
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

export function buildSubtaskCounts(counts: {
  total: number | string
  completed: number | string
}): SubtaskCounts {
  return {
    completed: Number(counts.completed),
    total: Number(counts.total),
  }
}
