import type { TaskWithProjectRecord } from '../tasks/tasks.schemas.js'

export interface MyFocusResponse {
  today: string
  overdue: TaskWithProjectRecord[]
  inProgress: TaskWithProjectRecord[]
  dueNext7Days: TaskWithProjectRecord[]
}
