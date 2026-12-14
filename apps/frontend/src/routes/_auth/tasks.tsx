import { ErrorState } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { AllTasksPage, fetchAllTasks } from '@/features/tasks'
import { createFileRoute, useRouter } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/tasks')({
  staticData: {
    breadcrumb: 'All Tasks',
    title: 'All Tasks',
    description: 'All unarchived tasks across active projects',
  },
  loader: async () => ({
    tasksPromise: fetchAllTasks(),
  }),
  component: AllTasksRouteComponent,
  errorComponent: AllTasksErrorComponent,
})

function AllTasksRouteComponent() {
  const { tasksPromise } = Route.useLoaderData()
  return <AllTasksPage tasksPromise={tasksPromise} />
}

function AllTasksErrorComponent() {
  const router = useRouter()
  return (
    <div className="flex flex-col items-center gap-3 pt-4">
      <ErrorState
        message="Failed to load All Tasks. Please try again."
        className="w-full rounded-md"
      />
      <Button type="button" variant="outline" size="sm" onClick={() => void router.invalidate()}>
        Retry
      </Button>
    </div>
  )
}
