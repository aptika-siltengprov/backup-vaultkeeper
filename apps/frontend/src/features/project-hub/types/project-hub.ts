export interface TasksProjectSummary {
  activeCount: number
  overdueCount: number
  inProgressCount: number
  nextMilestone: {
    id: number
    title: string
    dueDate: string | null
  } | null
}

export interface BackupProjectSummary {
  configured: boolean
  lastJobStatus: string | null
  lastJobAt: string | null
  nextScheduleRun: string | null
  defaultStorageTargetName: string | null
  overdue?: boolean
  overdue_since?: string | null
  lastVerificationStatus?: 'success' | 'failed' | null
  lastVerifiedAt?: string | null
}

export interface UptimeProjectSummary {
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
  tasks: TasksProjectSummary
  backup: BackupProjectSummary
  uptime: UptimeProjectSummary
}

export type ProjectHubDisplayStyle = 'card' | 'table'

export type ProjectHubSortOption = 'default' | 'name' | 'updated' | 'health'

export interface ProjectHubActions {
  onOpenDetail: (projectId: number, tab?: 'tasks' | 'backups' | 'uptime') => void
  onTogglePin: (project: ProjectHubSummaryItem) => void
  onEdit: (project: ProjectHubSummaryItem) => void
  onArchive: (project: ProjectHubSummaryItem) => void
  onDelete: (project: ProjectHubSummaryItem) => void
  onTriggerBackup: (project: ProjectHubSummaryItem) => void
}
