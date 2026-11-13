import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeIncidents } from '@/features/uptime/api/uptime-incidents-api.js'
import {
  fetchUptimeMonitor,
  fetchUptimeMonitorMetrics,
} from '@/features/uptime/api/uptime-monitors-api.js'
import { fetchUptimeProjects } from '@/features/uptime/api/uptime-projects-api.js'
import { UptimeMonitorDetailPage as UptimeMonitorDetailView } from '@/features/uptime/components/monitors/uptime-monitor-detail-page.js'
import type {
  Incident,
  MonitorMetrics,
  UptimeMonitor,
  UptimeProject,
} from '@/features/uptime/types/index.js'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/monitors/$monitorId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { monitorPromise?: Promise<{ name: string }> } | undefined
      if (loaderData?.monitorPromise) {
        return loaderData.monitorPromise.then((m) => m.name ?? 'Monitor Detail')
      }
      return 'Monitor Detail'
    },
  },
  loader: ({ params: { monitorId } }) => {
    const id = Number(monitorId)
    const monitorPromise = fetchUptimeMonitor(id)
    const metricsPromise = fetchUptimeMonitorMetrics(id)
    const incidentsPromise = fetchUptimeIncidents({ monitorId: id })
    const projectsPromise = fetchUptimeProjects()
    return { monitorPromise, metricsPromise, incidentsPromise, projectsPromise }
  },
  component: MonitorDetailPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load monitor details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function MonitorDetailPage() {
  const { monitorPromise, metricsPromise, incidentsPromise, projectsPromise } =
    Route.useLoaderData() as {
      monitorPromise: Promise<UptimeMonitor>
      metricsPromise: Promise<MonitorMetrics>
      incidentsPromise: Promise<Incident[]>
      projectsPromise: Promise<UptimeProject[]>
    }

  return (
    <UptimeMonitorDetailView
      monitorPromise={monitorPromise}
      metricsPromise={metricsPromise}
      incidentsPromise={incidentsPromise}
      projectsPromise={projectsPromise}
    />
  )
}
