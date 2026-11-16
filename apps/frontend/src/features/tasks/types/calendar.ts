import type { MilestoneRecord } from './milestone'
import type { TaskWithProjectRecord } from './task'

export interface CalendarMilestoneRecord extends MilestoneRecord {
  project: {
    id: number
    name: string
    key: string
    emoji: string
  }
}

export interface CalendarResponse {
  tasks: TaskWithProjectRecord[]
  milestones: CalendarMilestoneRecord[]
}

export interface CalendarQueryParams {
  from: string
  to: string
  projectId?: number
  includeDone?: boolean
}
