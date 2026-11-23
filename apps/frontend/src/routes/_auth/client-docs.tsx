import { createFileRoute } from '@tanstack/react-router'
import { ClientDocsPage } from '@/features/backup'
import { listProjects } from '@/features/projects'

export const Route = createFileRoute('/_auth/client-docs')({
  staticData: {
    breadcrumb: 'Client Docs',
    title: 'Client Integration Docs',
    description:
      'Reference guide and copyable snippets for integrating client apps with MeeAtWork.',
  },
  loader: async ({ abortController }) => {
    try {
      const apps = await listProjects(false, abortController.signal)
      return { apps }
    } catch {
      return { apps: [] }
    }
  },
  component: ClientDocsRouteComponent,
})

function ClientDocsRouteComponent() {
  const { apps } = Route.useLoaderData()
  return <ClientDocsPage apps={apps} />
}
