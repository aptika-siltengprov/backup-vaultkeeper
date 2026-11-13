import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeIncident } from '@/features/uptime/api/uptime-incidents-api.js'
import { UptimeIncidentDetailPage as UptimeIncidentDetailView } from '@/features/uptime/components/incidents/uptime-incident-detail-page.js'
import type { Incident } from '@/features/uptime/types/index.js'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/incidents/$incidentId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as
        { incidentPromise?: Promise<{ title?: string; cause?: string }> } | undefined
      if (loaderData?.incidentPromise) {
        return loaderData.incidentPromise.then((i) => i.title || i.cause || 'Incident Detail')
      }
      return 'Incident Detail'
    },
  },
  loader: ({ params: { incidentId } }) => {
    const id = Number(incidentId)
    const incidentPromise = fetchUptimeIncident(id)
    return { incidentPromise }
  },
  component: IncidentDetailPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load incident details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function IncidentDetailPage() {
  const { incidentPromise } = Route.useLoaderData() as {
    incidentPromise: Promise<Incident>
  }

  return <UptimeIncidentDetailView incidentPromise={incidentPromise} />
}
