import { PageWrapper } from '@/components/shared/page-wrapper'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePageHeader } from '@/hooks/use-page-header'
import { toast } from 'sonner'
import { updateProject } from '../../api/projects-api'
import type { MilestoneWithCounts, ProjectDetails, TaskRecord } from '../../types'
import { ProjectBoard } from '../board/project-board'
import { ProjectMilestones } from '../milestones/project-milestones'
import { MarkdownEditor } from '../tasks/markdown-editor'
import { ProjectTable } from '../table/project-table'
import { ProjectHeader } from './project-header'

export function ProjectDetailSkeleton() {
  return (
    <PageWrapper>
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-lg" />
        <Skeleton className="h-7 w-48 rounded-md" />
        <Skeleton className="h-5 w-14 rounded-md" />
      </div>
      <Skeleton className="h-8 w-72 rounded-md" />
      <Skeleton className="h-64 w-full rounded-xl" />
    </PageWrapper>
  )
}

interface ProjectDetailContentProps {
  project: ProjectDetails
  tasks: TaskRecord[]
  milestonesPromise?: Promise<MilestoneWithCounts[]>
  activeTab: string
  onTabChange: (nextTab: string) => void
  onSelectTask: (task: TaskRecord) => void
  onTasksChange: (next: TaskRecord[]) => void
  onOverviewSaved?: () => Promise<void> | void
}

export function ProjectDetailContent({
  project,
  tasks,
  milestonesPromise,
  activeTab,
  onTabChange,
  onSelectTask,
  onTasksChange,
  onOverviewSaved,
}: ProjectDetailContentProps) {
  usePageHeader({
    title: project.name,
    description: `${project.activeTaskCount} active tasks`,
  })

  const isArchived = project.archivedAt !== null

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

  return (
    <PageWrapper className="min-w-0">
      <ProjectHeader project={project} />

      <Tabs value={activeTab} onValueChange={onTabChange} className="space-y-4">
        <TabsList>
          <TabsTrigger className="data-active:bg-background!" value="board">
            Board
          </TabsTrigger>
          <TabsTrigger className="data-active:bg-background!" value="table">
            Table
          </TabsTrigger>
          <TabsTrigger className="data-active:bg-background!" value="overview">
            Overview
          </TabsTrigger>
          <TabsTrigger className="data-active:bg-background!" value="milestones">
            Milestones
          </TabsTrigger>
        </TabsList>

        <TabsContent value="board">
          <ProjectBoard
            projectId={project.id}
            tasks={tasks}
            isArchived={isArchived}
            onSelectTask={onSelectTask}
            onTasksChange={onTasksChange}
          />
        </TabsContent>

        <TabsContent value="table">
          <ProjectTable tasks={tasks} isArchived={isArchived} onSelectTask={onSelectTask} />
        </TabsContent>

        <TabsContent value="overview">
          <MarkdownEditor
            value={project.overviewMarkdown}
            onSave={handleSaveOverview}
            readOnly={isArchived}
            placeholder="Document architecture notes, goals, and reference links..."
            emptyPreviewText="No overview content yet."
          />
        </TabsContent>

        <TabsContent value="milestones">
          <ProjectMilestones
            projectId={project.id}
            isArchived={isArchived}
            milestonesPromise={milestonesPromise}
          />
        </TabsContent>
      </Tabs>
    </PageWrapper>
  )
}
