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

export interface DependenciesProjectSummary {
  configured: boolean
  target_count: number
  outdated_major: number
  outdated_minor: number
  outdated_patch: number
  vuln_critical: number
  vuln_high: number
  vuln_medium: number
  vuln_low: number
  last_scan_status: 'running' | 'success' | 'failed' | null
  last_scan_at: string | null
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
  dependencies: DependenciesProjectSummary
}

export type ProjectHubDisplayStyle = 'card' | 'table'

export type ProjectHubSortOption = 'default' | 'name' | 'updated' | 'health'

export interface ProjectHubActions {
  onOpenDetail: (projectId: number, tab?: 'tasks' | 'backups' | 'uptime' | 'dependencies') => void
  onTogglePin: (project: ProjectHubSummaryItem) => void
  onEdit: (project: ProjectHubSummaryItem) => void
  onArchive: (project: ProjectHubSummaryItem) => void
  onDelete: (project: ProjectHubSummaryItem) => void
  onTriggerBackup: (project: ProjectHubSummaryItem) => void
}
