export interface TaskMilestoneSummary {
  id: number
  name: string
  state: 'open' | 'closed'
  targetDate: string | null
}

export interface MilestoneRecord {
  id: number
  projectId: number
  name: string
  targetDate: string | null
  state: 'open' | 'closed'
  createdAt: string
  updatedAt: string
}

export interface MilestoneWithCounts extends MilestoneRecord {
  totalTaskCount: number
  unfinishedTaskCount: number
}

export interface CreateMilestoneInput {
  name: string
  targetDate?: string | null
}

export interface UpdateMilestoneInput {
  name?: string
  targetDate?: string | null
  state?: 'open' | 'closed'
  force?: boolean
}
