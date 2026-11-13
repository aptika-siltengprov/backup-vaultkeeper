import { ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { usePageHeader } from '@/hooks/use-page-header'
import { TaskDetailView } from '@/routes/_auth/projects/-components/task-detail-view'
import { fetchTask } from '@/services/fetch-task'
import type { TaskDetailRecord } from '@/types'
import { Await, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/projects/$projectId_/tasks/$taskKey')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { taskPromise?: Promise<TaskDetailRecord> } | undefined
      if (loaderData?.taskPromise) {
        return loaderData.taskPromise.then((t) => t.taskKey ?? 'Task')
      }
      return 'Task'
    },
    title: 'Task',
    description: 'Task details and subtasks',
  },
  loader: async ({ params: { taskKey } }) => ({
    taskPromise: fetchTask(taskKey),
  }),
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

function TaskPageHeaderSync({ taskKey, title }: { taskKey: string; title: string }) {
  usePageHeader({
    title: taskKey,
    description: title,
  })
  return null
}

function TaskFullPage() {
  const { taskPromise } = Route.useLoaderData()
  const { projectId } = Route.useParams()
  const router = useRouter()
  const navigate = useNavigate()

  return (
    <div className="mx-auto max-w-3xl py-6">
      <Await promise={taskPromise} fallback={<TaskFullPageSkeleton />}>
        {(task) => {
          if (String(task.projectId) !== projectId) {
            return (
              <ErrorState
                message="Task not found in this project (404)."
                className="rounded-md pt-4"
              />
            )
          }

          return (
            <>
              <TaskPageHeaderSync taskKey={task.taskKey} title={task.title} />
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
            </>
          )
        }}
      </Await>
    </div>
  )
}
