import type { TaskWithProjectRecord } from './task'

export interface MyFocusResponse {
  today: string
  overdue: TaskWithProjectRecord[]
  inProgress: TaskWithProjectRecord[]
  dueNext7Days: TaskWithProjectRecord[]
}
