import { ErrorState } from '@/components/shared/placeholder-states'
import { MyFocusPage } from '@/features/tasks'
import { fetchMyFocus } from '@/features/tasks/api/my-focus-api'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/my-focus')({
  staticData: {
    breadcrumb: 'My Focus',
    title: 'My Focus',
    description: 'Tasks overdue, in progress, and due in the next 7 days across active projects',
  },
  loader: async () => ({
    myFocusPromise: fetchMyFocus(),
  }),
  component: MyFocusRouteComponent,
  errorComponent: () => (
    <ErrorState message="Failed to load My Focus. Please try again." className="rounded-md pt-4" />
  ),
})

function MyFocusRouteComponent() {
  const { myFocusPromise } = Route.useLoaderData()
  return <MyFocusPage myFocusPromise={myFocusPromise} />
}
