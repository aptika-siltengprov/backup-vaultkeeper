import { ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePageHeader } from '@/hooks/use-page-header'
import { ProjectBoard } from '@/routes/_auth/projects/-components/project-board'
import { ProjectTable } from '@/routes/_auth/projects/-components/project-table'
import { MarkdownEditor } from '@/routes/_auth/projects/-components/markdown-editor'
import { ProjectHeader } from '@/routes/_auth/projects/-components/project-header'
import { TaskDetailSheet } from '@/routes/_auth/projects/-components/task-detail-sheet'
import { ProjectMilestones } from '@/routes/_auth/projects/-components/project-milestones'
import { fetchProject } from '@/services/fetch-project'
import { fetchProjectTasks } from '@/services/fetch-tasks'
import { fetchProjectMilestones } from '@/services/fetch-project-milestones'
import { updateProject } from '@/services/update-project'
import type { MilestoneWithCounts, ProjectDetails, TaskRecord } from '@/types'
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
    title: 'Project',
    description: 'Project board, tasks, overview, and milestones',
  },
  loader: async ({ params: { projectId } }) => {
    const id = Number(projectId)
    const projectPromise = fetchProject(id)
    const tasksPromise = fetchProjectTasks(id)
    const milestonesPromise = fetchProjectMilestones(id)
    return { projectPromise, tasksPromise, milestonesPromise }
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
  milestonesPromise,
  onTasksChange,
}: {
  project: ProjectDetails
  tasks: TaskRecord[]
  milestonesPromise?: Promise<MilestoneWithCounts[]>
  onTasksChange: (next: TaskRecord[]) => void
}) {
  const router = useRouter()
  const navigate = useNavigate({ from: Route.fullPath })

  usePageHeader({
    title: project.name,
    description: `${project.activeTaskCount} active tasks`,
  })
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
    <div className="min-w-0 space-y-6 py-4">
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
            onTasksChange={onTasksChange}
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
          <ProjectMilestones
            projectId={project.id}
            isArchived={isArchived}
            milestonesPromise={milestonesPromise}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ProjectDetailPage() {
  const { projectPromise, tasksPromise, milestonesPromise } = Route.useLoaderData()
  const combinedPromise = React.useMemo(
    () => Promise.all([projectPromise, tasksPromise]),
    [projectPromise, tasksPromise],
  )
  const { projectId } = Route.useParams()
  const navigate = useNavigate({ from: Route.fullPath })
  const search = Route.useSearch()
  const [localTasks, setLocalTasks] = React.useState<{
    source: TaskRecord[]
    items: TaskRecord[]
  } | null>(null)
  const latestTasksRef = React.useRef<{
    source: TaskRecord[]
    current: TaskRecord[]
  } | null>(null)

  const handleCloseTask = () => {
    void navigate({
      search: (prev) => ({ ...prev, task: undefined }),
      replace: true,
    })
  }

  return (
    <>
      <Await promise={combinedPromise} fallback={<ProjectDetailSkeleton />}>
        {([project, loaderTasks]) => {
          const currentTasks =
            localTasks && localTasks.source === loaderTasks ? localTasks.items : loaderTasks
          latestTasksRef.current = { source: loaderTasks, current: currentTasks }
          return (
            <ProjectDetailContent
              key={project.id}
              project={project}
              tasks={currentTasks}
              milestonesPromise={milestonesPromise}
              onTasksChange={(next) => {
                setLocalTasks({ source: loaderTasks, items: next })
              }}
            />
          )
        }}
      </Await>

      <TaskDetailSheet
        projectId={projectId}
        taskKey={search.task}
        onClose={handleCloseTask}
        onTaskUpdated={(updated) => {
          const latest = latestTasksRef.current
          if (!latest) return
          const exists = latest.current.some((t) => t.id === updated.id)
          const next = exists
            ? latest.current.map((t) => (t.id === updated.id ? updated : t))
            : [...latest.current, updated]
          setLocalTasks({ source: latest.source, items: next })
        }}
        onTaskDeleted={(deletedKey) => {
          const latest = latestTasksRef.current
          if (!latest) return
          setLocalTasks({
            source: latest.source,
            items: latest.current.filter((t) => t.taskKey !== deletedKey),
          })
        }}
      />
    </>
  )
}
