import { createFileRoute } from '@tanstack/react-router'
import { ClientDocsPage } from '@/features/backup'
import { listProjects } from '@/features/projects'

export const Route = createFileRoute('/_auth/client-docs')({
  staticData: {
    breadcrumb: 'Client Docs',
    title: 'Client Integration Docs',
    description:
      'Reference guide and copyable snippets for integrating client projects with MeeAtWork.',
  },
  loader: async ({ abortController }) => {
    try {
      const projects = await listProjects(false, abortController.signal)
      return { projects }
    } catch {
      return { projects: [] }
    }
  },
  component: ClientDocsRouteComponent,
})

function ClientDocsRouteComponent() {
  const { projects } = Route.useLoaderData()
  return <ClientDocsPage projects={projects} />
}
