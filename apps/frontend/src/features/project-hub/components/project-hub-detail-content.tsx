import { PageWrapper } from '@/components/shared/page-wrapper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  ProjectHeader,
  updateProject,
  type MilestoneWithCounts,
  type ProjectDetails,
  type TaskRecord,
} from '@/features/tasks'
import { usePageHeader } from '@/hooks/use-page-header'
import { RiPlayLine, RiPushpinFill, RiPushpinLine } from '@remixicon/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { pinProject, unpinProject } from '../api/project-hub-api'
import { notifyProjectHubChanged } from '../lib/project-hub-events'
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
  const [pinned, setPinned] = useState(summary?.pinned ?? false)
  const [backupTriggerOpen, setBackupTriggerOpen] = useState(false)

  const handleTogglePin = async () => {
    const nextPinned = !pinned
    setPinned(nextPinned)
    try {
      if (nextPinned) {
        await pinProject(project.id)
      } else {
        await unpinProject(project.id)
      }
      notifyProjectHubChanged()
    } catch {
      setPinned(!nextPinned)
      toast.error('Failed to update pin')
    }
  }

  const handleSaveOverview = async (overviewMarkdown: string) => {
    const result = await updateProject(project.id, { overviewMarkdown })
    if (!result.success) {
      toast.error(result.error)
      return false
    }
    toast.success('Overview saved')
    if (onOverviewSaved) {
      await onOverviewSaved()
    }
    return true
  }

  const fallbackSummary: ProjectHubSummaryItem = summary ?? {
    id: project.id,
    name: project.name,
    key: project.key,
    description: null,
    logoUrl: null,
    tags: [],
    updatedAt: project.updatedAt,
    pinned,
    pinnedAt: null,
    tasks: {
      activeCount: project.activeTaskCount,
      overdueCount: 0,
      inProgressCount: 0,
      nextMilestone: null,
    },
    backup: {
      configured: false,
      lastJobStatus: null,
      lastJobAt: null,
      nextScheduleRun: null,
      defaultStorageTargetName: null,
    },
    uptime: {
      configured: false,
      health: 'unknown',
      monitorsUp: 0,
      monitorsTotal: 0,
      openIncidents: 0,
    },
  }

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
