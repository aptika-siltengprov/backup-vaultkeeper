import type { TasksProjectSummary } from '../tasks/index.js'
import type { BackupProjectSummary } from '../backup/index.js'
import type { UptimeProjectSummary } from '../uptime/index.js'
import type { DependenciesProjectSummary } from '../dependencies/index.js'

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
  tasks: TasksProjectSummary
  backup: BackupProjectSummary
  uptime: UptimeProjectSummary
  dependencies: DependenciesProjectSummary
}
