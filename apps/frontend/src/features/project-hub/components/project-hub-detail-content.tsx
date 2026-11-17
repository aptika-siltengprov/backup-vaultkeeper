import { PageWrapper } from '@/components/shared/page-wrapper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ProjectHeader,
  type MilestoneWithCounts,
  type ProjectDetails,
  type TaskRecord,
} from '@/features/tasks'
import { usePageHeader } from '@/hooks/use-page-header'
import { RiPlayLine, RiPushpinFill, RiPushpinLine } from '@remixicon/react'
import { useState } from 'react'
import { useProjectHubDetail } from '../hooks/use-project-hub-detail'
import type { ProjectHubSummaryItem } from '../types/project-hub'
import { ProjectBackupsTab } from './project-backups-tab'
import { ProjectOverviewTab, type ProjectHubTab } from './project-overview-tab'
import { ProjectTasksTab, type TasksSubView } from './project-tasks-tab'
import { ProjectUptimeTab } from './project-uptime-tab'

interface ProjectHubDetailContentProps {
  project: ProjectDetails
  summary?: ProjectHubSummaryItem
  tasks: TaskRecord[]
  milestonesPromise?: Promise<MilestoneWithCounts[]>
  activeTab: ProjectHubTab
  tasksView: TasksSubView
  onTabChange: (tab: ProjectHubTab) => void
  onTasksViewChange: (view: TasksSubView) => void
  onSelectTask: (task: TaskRecord) => void
  onTasksChange: (next: TaskRecord[]) => void
  onOverviewSaved?: () => Promise<void> | void
}

export function ProjectHubDetailContent({
  project,
  summary,
  tasks,
  milestonesPromise,
  activeTab,
  tasksView,
  onTabChange,
  onTasksViewChange,
  onSelectTask,
  onTasksChange,
  onOverviewSaved,
}: ProjectHubDetailContentProps) {
  usePageHeader({
    title: project.name,
    description: `${project.activeTaskCount} active tasks`,
  })

  const isArchived = project.archivedAt !== null
  const [backupTriggerOpen, setBackupTriggerOpen] = useState(false)
  const {
    pinned,
    resolvedSummary: fallbackSummary,
    handleTogglePin,
    handleSaveOverview,
  } = useProjectHubDetail(project, summary, onOverviewSaved)

  return (
    <PageWrapper className="min-w-0">
      <div className="space-y-2">
        <ProjectHeader project={project} />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="capitalize">
              {fallbackSummary.uptime.health}
            </Badge>
            {fallbackSummary.tags.map((tag) => (
              <Badge key={tag} variant="secondary">
                {tag}
              </Badge>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label={pinned ? 'Unpin project' : 'Pin project'}
              onClick={handleTogglePin}
            >
              {pinned ? (
                <RiPushpinFill className="h-4 w-4" />
              ) : (
                <RiPushpinLine className="h-4 w-4" />
              )}
              {pinned ? 'Pinned' : 'Pin'}
            </Button>

            {activeTab === 'backups' && (
              <Button size="sm" disabled={isArchived} onClick={() => setBackupTriggerOpen(true)}>
                <RiPlayLine className="h-4 w-4" />
                Trigger Backup
              </Button>
            )}
          </div>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => onTabChange(v as ProjectHubTab)}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger className="data-active:bg-background!" value="overview">
            Overview
          </TabsTrigger>
          <TabsTrigger className="data-active:bg-background!" value="tasks">
            Tasks
          </TabsTrigger>
          <TabsTrigger className="data-active:bg-background!" value="backups">
            Backups
          </TabsTrigger>
          <TabsTrigger className="data-active:bg-background!" value="uptime">
            Uptime
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <ProjectOverviewTab
            summary={fallbackSummary}
            overviewMarkdown={project.overviewMarkdown}
            isArchived={isArchived}
            onSaveOverview={handleSaveOverview}
            onSelectTab={onTabChange}
          />
        </TabsContent>

        <TabsContent value="tasks">
          <ProjectTasksTab
            projectId={project.id}
            tasks={tasks}
            milestonesPromise={milestonesPromise}
            view={tasksView}
            isArchived={isArchived}
            onViewChange={onTasksViewChange}
            onSelectTask={onSelectTask}
            onTasksChange={onTasksChange}
          />
        </TabsContent>

        <TabsContent value="backups">
          <ProjectBackupsTab
            project={project as never}
            isArchived={isArchived}
            triggerOpen={backupTriggerOpen}
            onTriggerOpenChange={setBackupTriggerOpen}
          />
        </TabsContent>

        <TabsContent value="uptime">
          <ProjectUptimeTab projectId={project.id} />
        </TabsContent>
      </Tabs>
    </PageWrapper>
  )
}
