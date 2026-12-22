import { PageWrapper } from '@/components/shared/page-wrapper'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ProjectDependenciesTab } from '@/features/dependencies'
import { ProjectDeleteDialog, ProjectModal, type Project } from '@/features/projects'
import {
  deleteProject,
  ProjectHeader,
  updateProject,
  type MilestoneWithCounts,
  type ProjectDetails,
  type TaskRecord,
} from '@/features/tasks'
import { usePageHeader } from '@/hooks/use-page-header'
import {
  RiAddLine,
  RiArchiveLine,
  RiDashboard2Line,
  RiDeleteBinLine,
  RiEditLine,
  RiPlayLine,
  RiPulseLine,
  RiPushpinFill,
  RiPushpinLine,
  RiRestartLine,
  RiSettings4Line,
  RiShieldLine,
  RiTaskLine,
} from '@remixicon/react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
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
  initialTargetId?: number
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
  initialTargetId,
  onTabChange,
  onTasksViewChange,
  onSelectTask,
  onTasksChange,
  onOverviewSaved,
}: ProjectHubDetailContentProps) {
  const router = useRouter()
  const navigate = useNavigate()
  const isArchived = project.archivedAt !== null
  const [backupConfigOpen, setBackupConfigOpen] = useState(false)
  const [backupTriggerOpen, setBackupTriggerOpen] = useState(false)
  const [uptimeAddServiceOpen, setUptimeAddServiceOpen] = useState(false)
  const [dependenciesAddTargetOpen, setDependenciesAddTargetOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const {
    pinned,
    resolvedSummary: fallbackSummary,
    handleTogglePin,
    handleSaveOverview,
  } = useProjectHubDetail(project, summary, onOverviewSaved)

  const handleArchive = async () => {
    const result = await updateProject(project.id, { archived: true })
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Project "${project.name}" archived`)
    await router.invalidate()
  }

  const handleRestore = async () => {
    const result = await updateProject(project.id, { archived: false })
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Project "${project.name}" restored`)
    await router.invalidate()
  }

  const handleDeleteConfirm = async () => {
    setDeleting(true)
    const result = await deleteProject(project.id)
    setDeleting(false)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    setDeleteDialogOpen(false)
    toast.success(`Project "${project.name}" permanently deleted`)
    await router.invalidate()
    await navigate({ to: '/' })
  }

  usePageHeader({
    title: project.name,
    description: `${project.activeTaskCount} active tasks`,
    action: {
      label: pinned ? 'Pinned' : 'Pin',
      icon: pinned ? <RiPushpinFill className="h-4 w-4" /> : <RiPushpinLine className="h-4 w-4" />,
      variant: 'outline',
      ariaLabel: pinned ? 'Unpin project' : 'Pin project',
      onClick: handleTogglePin,
    },
    menuActions: [
      ...(isArchived
        ? [
            {
              label: 'Restore',
              icon: <RiRestartLine />,
              onClick: () => void handleRestore(),
            },
          ]
        : [
            {
              label: 'Edit',
              icon: <RiEditLine />,
              onClick: () => setEditModalOpen(true),
            },
            {
              label: 'Archive',
              icon: <RiArchiveLine />,
              onClick: () => void handleArchive(),
            },
          ]),
      {
        label: 'Delete',
        icon: <RiDeleteBinLine />,
        variant: 'destructive',
        onClick: () => setDeleteDialogOpen(true),
      },
    ],
  })

  return (
    <PageWrapper className="min-w-0">
      <div className="space-y-2">
        <ProjectHeader project={project} hideActions />

        {/* <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline" className="capitalize">
            {fallbackSummary.uptime.health}
          </Badge>
          {fallbackSummary.tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div> */}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => onTabChange(v as ProjectHubTab)}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger className="data-active:bg-background!" value="overview">
              <RiDashboard2Line className="h-4 w-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger className="data-active:bg-background!" value="tasks">
              <RiTaskLine className="h-4 w-4" />
              Tasks
            </TabsTrigger>
            <TabsTrigger className="data-active:bg-background!" value="backups">
              <RiArchiveLine className="h-4 w-4" />
              Backups
            </TabsTrigger>
            <TabsTrigger className="data-active:bg-background!" value="uptime">
              <RiPulseLine className="h-4 w-4" />
              Uptime
            </TabsTrigger>
            <TabsTrigger className="data-active:bg-background!" value="dependencies">
              <RiShieldLine className="h-4 w-4" />
              Dependencies
            </TabsTrigger>
          </TabsList>

          {activeTab === 'backups' && (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={isArchived}
                onClick={() => setBackupConfigOpen(true)}
              >
                <RiSettings4Line className="h-4 w-4" />
                Configure Backup
              </Button>
              <Button
                size="sm"
                disabled={isArchived}
                onClick={() => setBackupTriggerOpen(true)}
                variant={'destructive'}
              >
                <RiPlayLine className="h-4 w-4" />
                Trigger Backup
              </Button>
            </div>
          )}

          {activeTab === 'uptime' && !isArchived && (
            <Button size="sm" onClick={() => setUptimeAddServiceOpen(true)}>
              <RiAddLine className="h-4 w-4" />
              Add Service
            </Button>
          )}

          {activeTab === 'dependencies' && !isArchived && (
            <Button size="sm" onClick={() => setDependenciesAddTargetOpen(true)}>
              <RiAddLine className="h-4 w-4" />
              Add Target
            </Button>
          )}
        </div>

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
            overdue={summary?.backup.overdue}
            overdueSince={summary?.backup.overdue_since}
            verificationStatus={summary?.backup.lastVerificationStatus}
            verifiedAt={summary?.backup.lastVerifiedAt}
            configOpen={backupConfigOpen}
            onConfigOpenChange={setBackupConfigOpen}
            triggerOpen={backupTriggerOpen}
            onTriggerOpenChange={setBackupTriggerOpen}
          />
        </TabsContent>

        <TabsContent value="uptime">
          <ProjectUptimeTab
            projectId={project.id}
            isArchived={isArchived}
            serviceModalOpen={uptimeAddServiceOpen}
            onServiceModalOpenChange={setUptimeAddServiceOpen}
          />
        </TabsContent>

        <TabsContent value="dependencies">
          <ProjectDependenciesTab
            projectId={project.id}
            isArchived={isArchived}
            initialTargetId={initialTargetId}
            createDialogOpen={dependenciesAddTargetOpen}
            onCreateDialogOpenChange={setDependenciesAddTargetOpen}
          />
        </TabsContent>
      </Tabs>

      <ProjectModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        project={project as unknown as Project}
        onSuccess={() => void router.invalidate()}
      />

      <ProjectDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        projectName={project.name}
        onConfirm={() => void handleDeleteConfirm()}
        isPending={deleting}
      />
    </PageWrapper>
  )
}
