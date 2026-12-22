import { ErrorState } from '@/components/shared/placeholder-states'
import {
  fetchProjectHubSummaries,
  ProjectHubDetailContent,
  type ProjectHubSummaryItem,
  type ProjectHubTab,
  type TasksSubView,
} from '@/features/project-hub'
import {
  fetchProject,
  fetchProjectMilestones,
  fetchProjectTasks,
  ProjectDetailSkeleton,
  TaskDetailSheet,
  type ProjectDetails,
  type TaskRecord,
} from '@/features/tasks'
import { Await, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { z } from 'zod'

const projectSearchSchema = z.object({
  tab: z
    .enum([
      'overview',
      'tasks',
      'backups',
      'uptime',
      'dependencies',
      'board',
      'table',
      'milestones',
    ])
    .optional(),
  view: z.enum(['board', 'table', 'milestones', 'jobs', 'keys']).optional(),
  task: z.string().optional(),
  targetId: z.coerce.number().int().positive().optional(),
})

function resolveTabAndView(
  tabParam: z.infer<typeof projectSearchSchema>['tab'],
  viewParam: z.infer<typeof projectSearchSchema>['view'],
): { activeTab: ProjectHubTab; tasksView: TasksSubView } {
  if (tabParam === 'board' || tabParam === 'table' || tabParam === 'milestones') {
    return { activeTab: 'tasks', tasksView: tabParam }
  }
  const tasksView: TasksSubView =
    viewParam === 'board' || viewParam === 'table' || viewParam === 'milestones'
      ? viewParam
      : 'board'
  if (
    tabParam === 'tasks' ||
    tabParam === 'backups' ||
    tabParam === 'uptime' ||
    tabParam === 'dependencies'
  ) {
    return { activeTab: tabParam, tasksView }
  }
  return { activeTab: 'overview', tasksView }
}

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
    description: 'Project overview, tasks, backups, and uptime',
  },
  loader: async ({ params: { projectId } }) => {
    const id = Number(projectId)
    const projectPromise = fetchProject(id)
    const tasksPromise = fetchProjectTasks(id)
    const milestonesPromise = fetchProjectMilestones(id)
    const summariesPromise = fetchProjectHubSummaries().catch(() => [] as ProjectHubSummaryItem[])
    return { projectPromise, tasksPromise, milestonesPromise, summariesPromise }
  },
  component: ProjectDetailPage,
  errorComponent: () => (
    <ErrorState message="Failed to load project. Please try again." className="rounded-md pt-4" />
  ),
})

function ProjectDetailPage() {
  const router = useRouter()
  const { projectPromise, tasksPromise, milestonesPromise, summariesPromise } =
    Route.useLoaderData()
  const combinedPromise = React.useMemo(
    () => Promise.all([projectPromise, tasksPromise, summariesPromise]),
    [projectPromise, tasksPromise, summariesPromise],
  )
  const { projectId } = Route.useParams()
  const navigate = useNavigate({ from: Route.fullPath })
  const search = Route.useSearch()
  const { activeTab, tasksView } = resolveTabAndView(search.tab, search.view)

  const [localTasks, setLocalTasks] = React.useState<{
    source: TaskRecord[]
    items: TaskRecord[]
  } | null>(null)
  const latestTasksRef = React.useRef<{
    source: TaskRecord[]
    current: TaskRecord[]
  } | null>(null)

  const handleTabChange = (nextTab: ProjectHubTab) => {
    void navigate({
      search: (prev) => ({ ...prev, tab: nextTab }),
      replace: true,
    })
  }

  const handleTasksViewChange = (nextView: TasksSubView) => {
    void navigate({
      search: (prev) => ({ ...prev, tab: 'tasks', view: nextView }),
      replace: true,
    })
  }

  const handleSelectTask = (task: TaskRecord) => {
    void navigate({
      search: (prev) => ({ ...prev, task: task.taskKey }),
      replace: true,
    })
  }

  const handleCloseTask = () => {
    void navigate({
      search: (prev) => ({ ...prev, task: undefined }),
      replace: true,
    })
  }

  return (
    <>
      <Await promise={combinedPromise} fallback={<ProjectDetailSkeleton />}>
        {([project, loaderTasks, summaries]) => {
          const currentTasks =
            localTasks && localTasks.source === loaderTasks ? localTasks.items : loaderTasks
          latestTasksRef.current = { source: loaderTasks, current: currentTasks }
          const summary = summaries.find((s) => s.id === project.id)
          return (
            <ProjectHubDetailContent
              key={project.id}
              project={project}
              summary={summary}
              tasks={currentTasks}
              milestonesPromise={milestonesPromise}
              activeTab={activeTab}
              tasksView={tasksView}
              initialTargetId={search.targetId}
              onTabChange={handleTabChange}
              onTasksViewChange={handleTasksViewChange}
              onSelectTask={handleSelectTask}
              onTasksChange={(next) => {
                setLocalTasks({ source: loaderTasks, items: next })
              }}
              onOverviewSaved={() => router.invalidate()}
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
