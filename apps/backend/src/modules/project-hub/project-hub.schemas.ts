import { z } from 'zod'

export const projectIdParamSchema = z.object({
  projectId: z.coerce.number().int().positive(),
})

export interface ProjectHubTasksSummary {
  activeCount: number
  overdueCount: number
  inProgressCount: number
  nextMilestone: {
    id: number
    title: string
    dueDate: string | null
  } | null
}

export interface ProjectHubBackupSummary {
  configured: boolean
  lastJobStatus: string | null
  lastJobAt: string | null
  nextScheduleRun: string | null
  defaultStorageTargetName: string | null
}

export interface ProjectHubUptimeSummary {
  configured: boolean
  health: 'up' | 'degraded' | 'down' | 'unknown'
  monitorsUp: number
  monitorsTotal: number
  openIncidents: number
}

export interface ProjectHubSummaryItem {
  id: number
  name: string
  key: string
  description: string | null
  logoUrl: string | null
  tags: string[]
  updatedAt: string
  pinned: boolean
  pinnedAt: string | null
  tasks: ProjectHubTasksSummary
  backup: ProjectHubBackupSummary
  uptime: ProjectHubUptimeSummary
}
