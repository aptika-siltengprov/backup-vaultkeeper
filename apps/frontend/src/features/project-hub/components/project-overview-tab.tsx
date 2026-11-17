import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MarkdownEditor } from '@/features/tasks'
import { RiArrowRightLine, RiDatabase2Line, RiPulseLine, RiTaskLine } from '@remixicon/react'
import type { ProjectHubSummaryItem } from '../types/project-hub'

export type ProjectHubTab = 'overview' | 'tasks' | 'backups' | 'uptime'

interface ProjectOverviewTabProps {
  summary: ProjectHubSummaryItem
  overviewMarkdown: string
  isArchived: boolean
  onSaveOverview: (markdown: string) => Promise<boolean>
  onSelectTab: (tab: ProjectHubTab) => void
}

export function ProjectOverviewTab({
  summary,
  overviewMarkdown,
  isArchived,
  onSaveOverview,
  onSelectTab,
}: ProjectOverviewTabProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <RiTaskLine className="h-4 w-4 text-muted-foreground" />
              Tasks
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              aria-label="Open Tasks"
              onClick={() => onSelectTab('tasks')}
            >
              Open <RiArrowRightLine className="ml-1 h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p className="text-foreground font-semibold">{summary.tasks.activeCount} active</p>
            <p>
              {summary.tasks.inProgressCount} in progress · {summary.tasks.overdueCount} overdue
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <RiDatabase2Line className="h-4 w-4 text-muted-foreground" />
              Backups
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              aria-label="Open Backups"
              onClick={() => onSelectTab('backups')}
            >
              Open <RiArrowRightLine className="ml-1 h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p className="text-foreground font-semibold">
              {summary.backup.configured
                ? (summary.backup.lastJobStatus ?? 'Configured')
                : 'Not configured'}
            </p>
            <p>{summary.backup.defaultStorageTargetName ?? 'No default target'}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <RiPulseLine className="h-4 w-4 text-muted-foreground" />
              Uptime
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              aria-label="Open Uptime"
              onClick={() => onSelectTab('uptime')}
            >
              Open <RiArrowRightLine className="ml-1 h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p className="text-foreground font-semibold">{summary.uptime.health}</p>
            <p>
              {summary.uptime.monitorsUp}/{summary.uptime.monitorsTotal} monitors up
            </p>
          </CardContent>
        </Card>
      </div>

      <MarkdownEditor
        value={overviewMarkdown}
        onSave={onSaveOverview}
        readOnly={isArchived}
        placeholder="Document architecture notes, goals, and reference links..."
        emptyPreviewText="No overview content yet."
      />
    </div>
  )
}
