import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeMonitors, fetchUptimeTags } from '@/features/uptime/api/uptime-monitors-api.js'
import { fetchUptimeProjects } from '@/features/uptime/api/uptime-projects-api.js'
import { UptimeMonitorsPage as UptimeMonitorsView } from '@/features/uptime/components/monitors/uptime-monitors-page.js'
import type { UptimeMonitor, UptimeProject } from '@/features/uptime/types/index.js'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/monitors/')({
  loader: () => {
    const dataPromise = Promise.all([
      fetchUptimeMonitors(),
      fetchUptimeProjects(),
      fetchUptimeTags(),
    ]).then(([monitors, projects, tags]) => ({
      monitors,
      projects,
      tags,
    }))
    return { dataPromise }
  },
  component: UptimeMonitorsPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load uptime monitors. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function UptimeMonitorsPage() {
  const { dataPromise } = Route.useLoaderData() as {
    dataPromise: Promise<{
      monitors: UptimeMonitor[]
      projects: UptimeProject[]
      tags: string[]
    }>
  }

  return <UptimeMonitorsView dataPromise={dataPromise} />
}
