import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeMonitors } from '@/features/uptime/api/uptime-monitors-api.js'
import { fetchUptimeProject } from '@/features/uptime/api/uptime-projects-api.js'
import { UptimeProjectDetailPage as UptimeProjectDetailView } from '@/features/uptime/components/projects/uptime-project-detail-page.js'
import type { UptimeMonitor, UptimeProject } from '@/features/uptime/types/index.js'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/projects/$projectId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { projectPromise?: Promise<{ name: string }> } | undefined
      if (loaderData?.projectPromise) {
        return loaderData.projectPromise.then((p) => p.name ?? 'Project Detail')
      }
      return 'Project Detail'
    },
  },
  loader: ({ params: { projectId } }) => {
    const id = Number(projectId)
    const projectPromise = fetchUptimeProject(id)
    const monitorsPromise = fetchUptimeMonitors({ projectId: id })
    return { projectPromise, monitorsPromise }
  },
  component: ProjectDetailPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load project details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function ProjectDetailPage() {
  const { projectPromise, monitorsPromise } = Route.useLoaderData() as {
    projectPromise: Promise<UptimeProject>
    monitorsPromise: Promise<UptimeMonitor[]>
  }

  return (
    <UptimeProjectDetailView projectPromise={projectPromise} monitorsPromise={monitorsPromise} />
  )
}
