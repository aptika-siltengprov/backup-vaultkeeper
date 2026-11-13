import { ErrorState } from '@/components/shared/placeholder-states'
import { ProjectDetailContent, ProjectDetailSkeleton, TaskDetailSheet } from '@/features/tasks'
import { fetchProject } from '@/features/tasks/api/projects-api'
import { fetchProjectMilestones } from '@/features/tasks/api/milestones-api'
import { fetchProjectTasks } from '@/features/tasks/api/tasks-api'
import type { ProjectDetails, TaskRecord } from '@/features/tasks/types'
import { Await, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import * as React from 'react'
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

function ProjectDetailPage() {
  const router = useRouter()
  const { projectPromise, tasksPromise, milestonesPromise } = Route.useLoaderData()
  const combinedPromise = React.useMemo(
    () => Promise.all([projectPromise, tasksPromise]),
    [projectPromise, tasksPromise],
  )
  const { projectId } = Route.useParams()
  const navigate = useNavigate({ from: Route.fullPath })
  const search = Route.useSearch()
  const activeTab = search.tab ?? 'board'

  const [localTasks, setLocalTasks] = React.useState<{
    source: TaskRecord[]
    items: TaskRecord[]
  } | null>(null)
  const latestTasksRef = React.useRef<{
    source: TaskRecord[]
    current: TaskRecord[]
  } | null>(null)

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
              activeTab={activeTab}
              onTabChange={handleTabChange}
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
