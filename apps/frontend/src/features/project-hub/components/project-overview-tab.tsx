import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MarkdownEditor } from '@/features/tasks'
import { RiArrowRightLine, RiDatabase2Line, RiPulseLine, RiTaskLine } from '@remixicon/react'
import type { ProjectHubSummaryItem } from '../types/project-hub'

export type ProjectHubTab = 'overview' | 'tasks' | 'backups' | 'uptime' | 'dependencies'

interface ProjectOverviewTabProps {
  summary: ProjectHubSummaryItem
  overviewMarkdown: string
  isArchived: boolean
  onSaveOverview: (markdown: string) => Promise<boolean>
  onSelectTab: (tab: ProjectHubTab) => void
}

interface SummaryTileProps {
  title: string
  icon: React.ReactNode
  primary: string
  secondary: string
  onOpen: () => void
}

function SummaryTile({ title, icon, primary, secondary, onOpen }: SummaryTileProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          {icon}
          {title}
        </CardTitle>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          aria-label={`Open ${title}`}
          onClick={onOpen}
        >
          Open <RiArrowRightLine className="ml-1 h-3.5 w-3.5" />
        </Button>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        <p className="text-foreground font-semibold">{primary}</p>
        <p>{secondary}</p>
      </CardContent>
    </Card>
  )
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
        <SummaryTile
          title="Tasks"
          icon={<RiTaskLine className="h-4 w-4 text-muted-foreground" />}
          primary={`${summary.tasks.activeCount} active`}
          secondary={`${summary.tasks.inProgressCount} in progress · ${summary.tasks.overdueCount} overdue`}
          onOpen={() => onSelectTab('tasks')}
        />
        <SummaryTile
          title="Backups"
          icon={<RiDatabase2Line className="h-4 w-4 text-muted-foreground" />}
          primary={
            summary.backup.configured
              ? (summary.backup.lastJobStatus ?? 'Configured')
              : 'Not configured'
          }
          secondary={summary.backup.defaultStorageTargetName ?? 'No default target'}
          onOpen={() => onSelectTab('backups')}
        />
        <SummaryTile
          title="Uptime"
          icon={<RiPulseLine className="h-4 w-4 text-muted-foreground" />}
          primary={summary.uptime.health}
          secondary={`${summary.uptime.monitorsUp}/${summary.uptime.monitorsTotal} monitors up`}
          onOpen={() => onSelectTab('uptime')}
        />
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
