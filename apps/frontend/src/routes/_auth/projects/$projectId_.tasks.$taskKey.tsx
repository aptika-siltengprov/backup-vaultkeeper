import { ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { TaskDetailView } from '@/routes/_auth/projects/-components/task-detail-view'
import { fetchTask } from '@/services/fetch-task'
import type { TaskDetailRecord } from '@/types'
import { createFileRoute, notFound, useNavigate, useRouter } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/projects/$projectId_/tasks/$taskKey')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { task?: TaskDetailRecord } | undefined
      return loaderData?.task?.taskKey ?? 'Task'
    },
  },
  loader: async ({ params: { projectId, taskKey } }) => {
    const task = await fetchTask(taskKey)
    if (String(task.projectId) !== projectId) {
      throw notFound()
    }
    return { task }
  },
  pendingComponent: TaskFullPageSkeleton,
  component: TaskFullPage,
  errorComponent: () => (
    <ErrorState message="Failed to load task. Please try again." className="rounded-md pt-4" />
  ),
})

function TaskFullPageSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-6">
      <Skeleton className="h-5 w-20 rounded-none" />
      <Skeleton className="h-8 w-2/3 rounded-none" />
      <Skeleton className="h-48 w-full rounded-none" />
    </div>
  )
}

function TaskFullPage() {
  const { task } = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()

  return (
    <div className="mx-auto max-w-3xl py-6">
      <TaskDetailView
        task={task}
        mode="page"
        isProjectArchived={task.project.archivedAt !== null}
        onTaskUpdated={async () => {
          await router.invalidate()
        }}
        onTaskDeleted={async () => {
          await router.invalidate()
          await navigate({
            to: '/projects/$projectId',
            params: { projectId: String(task.projectId) },
          })
        }}
      />
    </div>
  )
}
