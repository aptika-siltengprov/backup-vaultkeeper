import { ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ProjectBoard } from '@/routes/_auth/projects/-components/project-board'
import { ProjectTable } from '@/routes/_auth/projects/-components/project-table'
import { MarkdownEditor } from '@/routes/_auth/projects/-components/markdown-editor'
import { ProjectHeader } from '@/routes/_auth/projects/-components/project-header'
import { TaskDetailSheet } from '@/routes/_auth/projects/-components/task-detail-sheet'
import { ProjectMilestones } from '@/routes/_auth/projects/-components/project-milestones'
import { fetchProject } from '@/services/fetch-projects'
import { fetchProjectTasks } from '@/services/fetch-tasks'
import { updateProject } from '@/services/update-project'
import type { ProjectDetails, TaskRecord } from '@/types'
import { Await, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { z } from 'zod'

const projectSearchSchema = z.object({
  tab: z.enum(['board', 'table', 'overview', 'milestones']).optional(),
  task: z.string().optional(),
})

export const Route = createFileRoute('/_auth/projects/$projectId')({
  validateSearch: projectSearchSchema,
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { projectPromise?: Promise<ProjectDetails> } | undefined
      if (loaderData?.projectPromise) {
        return loaderData.projectPromise.then((p) => p.name ?? 'Project')
      }
      return 'Project'
    },
  },
  loader: async ({ params: { projectId } }) => {
    const id = Number(projectId)
    const projectPromise = fetchProject(id)
    const tasksPromise = fetchProjectTasks(id)
    return { projectPromise, tasksPromise }
  },
  component: ProjectDetailPage,
  errorComponent: () => (
    <ErrorState message="Failed to load project. Please try again." className="rounded-md pt-4" />
  ),
})

function ProjectDetailSkeleton() {
  return (
    <div className="space-y-6 pt-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-none" />
        <Skeleton className="h-7 w-48 rounded-none" />
        <Skeleton className="h-5 w-14 rounded-none" />
      </div>
      <Skeleton className="h-8 w-72 rounded-none" />
      <Skeleton className="h-64 w-full rounded-none" />
    </div>
  )
}

function ProjectDetailContent({
  project,
  tasks,
}: {
  project: ProjectDetails
  tasks: TaskRecord[]
}) {
  const router = useRouter()
  const navigate = useNavigate({ from: Route.fullPath })
  const search = Route.useSearch()
  const activeTab = search.tab ?? 'board'
  const isArchived = project.archivedAt !== null

  const handleTabChange = (nextTab: string) => {
    if (
      nextTab === 'board' ||
      nextTab === 'table' ||
      nextTab === 'overview' ||
      nextTab === 'milestones'
    ) {
      void navigate({
        search: (prev) => ({ ...prev, tab: nextTab }),
        replace: true,
      })
    }
  }

  const handleSelectTask = (task: TaskRecord) => {
    void navigate({
      search: (prev) => ({ ...prev, task: task.taskKey }),
      replace: true,
    })
  }

  const handleSaveOverview = async (overviewMarkdown: string) => {
    const result = await updateProject(project.id, { overviewMarkdown })
    if (!result.success) {
      toast.error(result.error)
      return false
    }
    toast.success('Overview saved')
    await router.invalidate()
    return true
  }

  return (
    <div className="space-y-6 py-4">
      <ProjectHeader project={project} />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <TabsList>
          <TabsTrigger value="board">Board</TabsTrigger>
          <TabsTrigger value="table">Table</TabsTrigger>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="milestones">Milestones</TabsTrigger>
        </TabsList>

        <TabsContent value="board">
          <ProjectBoard
            projectId={project.id}
            tasks={tasks}
            isArchived={isArchived}
            onSelectTask={handleSelectTask}
          />
        </TabsContent>

        <TabsContent value="table">
          <ProjectTable tasks={tasks} isArchived={isArchived} onSelectTask={handleSelectTask} />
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
          <ProjectMilestones projectId={project.id} isArchived={isArchived} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ProjectDetailPage() {
  const { projectPromise, tasksPromise } = Route.useLoaderData()
  const combinedPromise = React.useMemo(
    () => Promise.all([projectPromise, tasksPromise]),
    [projectPromise, tasksPromise],
  )
  const navigate = useNavigate({ from: Route.fullPath })
  const search = Route.useSearch()

  const handleCloseTask = () => {
    void navigate({
      search: (prev) => ({ ...prev, task: undefined }),
      replace: true,
    })
  }

  return (
    <>
      <Await promise={combinedPromise} fallback={<ProjectDetailSkeleton />}>
        {([project, tasks]) => (
          <ProjectDetailContent key={project.id} project={project} tasks={tasks} />
        )}
      </Await>

      <TaskDetailSheet taskKey={search.task} onClose={handleCloseTask} />
    </>
  )
}
