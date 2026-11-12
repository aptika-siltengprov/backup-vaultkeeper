import { z } from 'zod'

const dateRegex = /^\d{4}-\d{2}-\d{2}$/

export function isValidCalendarDate(val: string): boolean {
  if (!dateRegex.test(val)) return false
  const [year, month, day] = val.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

const dueDateSchema = z
  .string()
  .trim()
  .regex(dateRegex, 'Due date must be in YYYY-MM-DD format')
  .refine(isValidCalendarDate, 'Due date must be a valid calendar date')
  .nullable()
  .optional()

export const taskStatusSchema = z.enum(['backlog', 'todo', 'in_progress', 'testing', 'done'])
export const taskPrioritySchema = z.enum(['none', 'low', 'medium', 'high'])
export const taskTypeSchema = z.enum(['feature', 'bug', 'chore'])

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(300),
  descriptionMarkdown: z.string().optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  type: taskTypeSchema.optional(),
  dueDate: dueDateSchema,
  milestoneId: z.number().int().positive().nullable().optional(),
  labelIds: z.array(z.number().int().positive()).optional(),
  link: z.string().trim().max(2048).optional(),
})

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title cannot be empty').max(300).optional(),
  descriptionMarkdown: z.string().optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  type: taskTypeSchema.optional(),
  dueDate: dueDateSchema,
  milestoneId: z.number().int().positive().nullable().optional(),
  labelIds: z.array(z.number().int().positive()).optional(),
  link: z.string().trim().max(2048).optional(),
  archived: z.boolean().optional(),
})

export const reorderTasksSchema = z.object({
  status: taskStatusSchema,
  taskIds: z.array(z.number().int().positive()),
  sourceStatus: taskStatusSchema.optional(),
  sourceTaskIds: z.array(z.number().int().positive()).optional(),
})

export const createSubtaskSchema = z.object({
  title: z.string().trim().min(1, 'Subtask title is required').max(300),
})

export const updateSubtaskSchema = z.object({
  title: z.string().trim().min(1, 'Subtask title cannot be empty').max(300).optional(),
  isDone: z.boolean().optional(),
})

export type TaskStatus = z.infer<typeof taskStatusSchema>
export type TaskPriority = z.infer<typeof taskPrioritySchema>
export type TaskType = z.infer<typeof taskTypeSchema>
export type CreateTaskInput = z.infer<typeof createTaskSchema>
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>
export type ReorderTasksInput = z.infer<typeof reorderTasksSchema>
export type CreateSubtaskInput = z.infer<typeof createSubtaskSchema>
export type UpdateSubtaskInput = z.infer<typeof updateSubtaskSchema>

export interface TaskLabelSummary {
  id: number
  name: string
  color: string
}

export interface TaskMilestoneSummary {
  id: number
  name: string
  state: 'open' | 'closed'
  targetDate: string | null
}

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
}

export interface TaskDetailRecord extends TaskRecord {
  subtasks: SubtaskRecord[]
  project: TaskProjectSummary
}

export interface TaskWithProjectRecord extends TaskRecord {
  project: TaskProjectSummary
}
