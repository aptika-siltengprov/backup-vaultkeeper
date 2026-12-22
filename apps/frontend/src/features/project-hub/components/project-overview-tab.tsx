import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MarkdownEditor } from '@/features/tasks'
import {
  RiArrowRightLine,
  RiDatabase2Line,
  RiPulseLine,
  RiShieldLine,
  RiTaskLine,
} from '@remixicon/react'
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
  const totalVulns =
    summary.dependencies.vulnCritical +
    summary.dependencies.vulnHigh +
    summary.dependencies.vulnMedium +
    summary.dependencies.vulnLow +
    summary.dependencies.vulnUnknown
  const totalOutdated =
    summary.dependencies.outdatedMajor +
    summary.dependencies.outdatedMinor +
    summary.dependencies.outdatedPatch

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
        <SummaryTile
          title="Dependencies"
          icon={<RiShieldLine className="h-4 w-4 text-muted-foreground" />}
          primary={
            summary.dependencies.configured
              ? `${totalVulns} vuln${totalVulns === 1 ? '' : 's'}`
              : 'Not configured'
          }
          secondary={
            summary.dependencies.configured
              ? `${totalOutdated} outdated · ${summary.dependencies.targetCount} target${summary.dependencies.targetCount === 1 ? '' : 's'}`
              : 'No targets configured'
          }
          onOpen={() => onSelectTab('dependencies')}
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
