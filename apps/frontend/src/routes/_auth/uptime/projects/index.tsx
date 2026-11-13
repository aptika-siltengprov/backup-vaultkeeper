import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchUptimeProjects } from '@/features/uptime/api/uptime-projects-api.js'
import { UptimeProjectsPage as UptimeProjectsView } from '@/features/uptime/components/projects/uptime-projects-page.js'
import type { UptimeProject } from '@/features/uptime/types/index.js'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/uptime/projects/')({
  loader: () => {
    const projectsPromise = fetchUptimeProjects()
    return { projectsPromise }
  },
  component: UptimeProjectsPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load uptime projects. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function UptimeProjectsPage() {
  const { projectsPromise } = Route.useLoaderData() as {
    projectsPromise: Promise<UptimeProject[]>
  }

  return <UptimeProjectsView projectsPromise={projectsPromise} />
}
