import { createFileRoute } from '@tanstack/react-router'
import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeOverview } from '@/features/uptime/api'
import { UptimeOverviewPage } from '@/features/uptime/components/overview'
import type { UptimeOverview } from '@/features/uptime/types'

export const Route = createFileRoute('/_auth/uptime/')({
  staticData: {
    breadcrumb: 'Overview',
  },
  loader: () => {
    const overviewPromise = fetchUptimeOverview()
    return { overviewPromise }
  },
  component: UptimeOverviewRouteComponent,
  errorComponent: () => <ErrorState message="Failed to load uptime overview. Please try again." />,
})

function UptimeOverviewRouteComponent() {
  const { overviewPromise } = Route.useLoaderData() as { overviewPromise: Promise<UptimeOverview> }
  return <UptimeOverviewPage overviewPromise={overviewPromise} />
}

export { UptimeOverviewPage }
