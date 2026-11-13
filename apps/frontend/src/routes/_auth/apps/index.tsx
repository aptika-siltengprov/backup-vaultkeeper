import { ErrorState } from '@/components/shared/placeholder-states'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'
import { fetchApps } from '@/features/backup/api/apps-api'
import { AppsPage } from '@/features/backup/components/apps/apps-page'
import type { App } from '@/features/backup/types/app'

export const Route = createFileRoute('/_auth/apps/')({
  loader: async () => {
    const appsPromise = fetchApps()
    return { appsPromise }
  },
  component: AppsRouteComponent,
  errorComponent: () => <ErrorState message="Failed to load apps. Please try again." />,
})

function AppsRouteComponent() {
  const { appsPromise } = useLoaderData({ strict: false }) as {
    appsPromise: Promise<App[]>
  }
  return <AppsPage appsPromise={appsPromise} />
}
