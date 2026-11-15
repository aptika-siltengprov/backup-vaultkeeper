import { PageWrapper } from '@/components/shared/page-wrapper'
import { ErrorState } from '@/components/shared/placeholder-states'
import { Skeleton } from '@/components/ui/skeleton'
import { TaskDetailView } from '@/features/tasks'
import { fetchTask } from '@/features/tasks/api/tasks-api'
import type { TaskDetailRecord } from '@/features/tasks/types'
import { usePageHeader } from '@/hooks/use-page-header'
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
    <PageWrapper className="mx-auto max-w-3xl">
      <Skeleton className="h-5 w-20 rounded-md" />
      <Skeleton className="h-8 w-2/3 rounded-md" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </PageWrapper>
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
    <PageWrapper className="mx-auto max-w-3xl">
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
    </PageWrapper>
  )
}
