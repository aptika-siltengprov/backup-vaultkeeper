import type { TaskLabelSummary } from './task-label'
import type { TaskMilestoneSummary } from './milestone'

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'testing' | 'done'
export type TaskPriority = 'none' | 'low' | 'medium' | 'high'
export type TaskType = 'feature' | 'bug' | 'chore'

export interface SubtaskCounts {
  completed: number
  total: number
}

export interface SubtaskRecord {
  id: number
  taskId: number
  title: string
  isDone: boolean
  position: number
  createdAt: string
  updatedAt: string
}

export interface TaskCommentRecord {
  id: number
  taskId: number
  authorUserId: string | null
  authorName: string
  agentKeyId: number | null
  agentKeyLabel: string | null
  bodyMarkdown: string
  createdAt: string
  updatedAt: string
}

export interface CreateTaskCommentInput {
  bodyMarkdown: string
}

export interface UpdateTaskCommentInput {
  bodyMarkdown: string
}

export interface TaskProjectSummary {
  id: number
  name: string
  key: string
  emoji: string
  archivedAt: string | null
}

export interface TaskRecord {
  id: number
  projectId: number
  taskNumber: number
  taskKey: string
  title: string
  descriptionMarkdown: string
  status: TaskStatus
  priority: TaskPriority
  type: TaskType
  dueDate: string | null
  milestoneId: number | null
  link: string
  position: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  labels: TaskLabelSummary[]
  milestone: TaskMilestoneSummary | null
  subtaskCounts: SubtaskCounts
  commentCount: number
}

export interface CreateTaskInput {
  title: string
  descriptionMarkdown?: string
  status?: TaskStatus
  priority?: TaskPriority
  type?: TaskType
  dueDate?: string | null
  milestoneId?: number | null
  labelIds?: number[]
  link?: string
}

export interface UpdateTaskInput {
  title?: string
  descriptionMarkdown?: string
  status?: TaskStatus
  priority?: TaskPriority
  type?: TaskType
  dueDate?: string | null
  milestoneId?: number | null
  labelIds?: number[]
  link?: string
  archived?: boolean
}

export interface ReorderTasksInput {
  status: TaskStatus
  taskIds: number[]
  sourceStatus?: TaskStatus
  sourceTaskIds?: number[]
}

export interface CreateSubtaskInput {
  title: string
}

export interface UpdateSubtaskInput {
  title?: string
  isDone?: boolean
}

export interface TaskDetailRecord extends TaskRecord {
  subtasks: SubtaskRecord[]
  comments: TaskCommentRecord[]
  project: TaskProjectSummary
}

export interface TaskWithProjectRecord extends TaskRecord {
  project: TaskProjectSummary
}
