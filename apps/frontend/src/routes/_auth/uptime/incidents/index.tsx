import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeIncidents } from '@/features/uptime/api/uptime-incidents-api.js'
import { fetchUptimeMonitors } from '@/features/uptime/api/uptime-monitors-api.js'
import { fetchUptimeProjects } from '@/features/uptime/api/uptime-projects-api.js'
import { UptimeIncidentsPage as UptimeIncidentsView } from '@/features/uptime/components/incidents/uptime-incidents-page.js'
import type { Incident, UptimeMonitor, UptimeProject } from '@/features/uptime/types/index.js'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/incidents/')({
  loader: () => {
    const incidentsPromise = fetchUptimeIncidents()
    const projectsPromise = fetchUptimeProjects()
    const monitorsPromise = fetchUptimeMonitors()
    return { incidentsPromise, projectsPromise, monitorsPromise }
  },
  component: IncidentsIndexPage,
  errorComponent: () => (
    <ErrorState message="Failed to load incidents. Please try again." className="rounded-md pt-4" />
  ),
})

export function IncidentsIndexPage() {
  const { incidentsPromise, projectsPromise, monitorsPromise } = Route.useLoaderData() as {
    incidentsPromise: Promise<Incident[]>
    projectsPromise: Promise<UptimeProject[]>
    monitorsPromise: Promise<UptimeMonitor[]>
  }

  return (
    <UptimeIncidentsView
      incidentsPromise={incidentsPromise}
      projectsPromise={projectsPromise}
      monitorsPromise={monitorsPromise}
    />
  )
}
