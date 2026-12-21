import { ErrorState } from '@/components/shared/placeholder-states'
import { GlobalDependenciesPage } from '@/features/dependencies'
import { fetchGlobalDependenciesOverview } from '@/features/dependencies/api/dependencies-api'
import type { GlobalDependenciesOverview } from '@/features/dependencies/types/dependency-types'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/dependencies')({
  staticData: {
    breadcrumb: 'Dependencies',
    title: 'Dependencies',
    description: 'Monitor outdated packages and vulnerabilities across all active projects',
  },
  loader: async () => ({
    overviewPromise: fetchGlobalDependenciesOverview({}),
  }),
  component: GlobalDependenciesRouteComponent,
  errorComponent: () => <ErrorState message="Failed to load dependency overview." />,
})

function GlobalDependenciesRouteComponent() {
  const { overviewPromise } = useLoaderData({ strict: false }) as {
    overviewPromise: Promise<GlobalDependenciesOverview>
  }
  return <GlobalDependenciesPage initialOverviewPromise={overviewPromise} />
}
