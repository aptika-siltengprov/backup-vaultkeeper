import { ErrorState } from '@/components/shared/placeholder-states'
import { CalendarPage, fetchCalendar, getVisibleRange } from '@/features/tasks'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/calendar')({
  staticData: {
    breadcrumb: 'Calendar',
    title: 'Calendar',
    description: 'Cross-project schedule of Task due dates and Milestone target dates',
  },
  loader: async () => {
    const { from, to } = getVisibleRange('month', new Date())
    return {
      initialCalendarPromise: fetchCalendar({ from, to }),
    }
  },
  component: CalendarRouteComponent,
  errorComponent: () => (
    <ErrorState message="Failed to load Calendar. Please try again." className="rounded-md pt-4" />
  ),
})

function CalendarRouteComponent() {
  const { initialCalendarPromise } = Route.useLoaderData()
  return <CalendarPage initialCalendarPromise={initialCalendarPromise} />
}
