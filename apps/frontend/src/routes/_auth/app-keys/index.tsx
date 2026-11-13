import { ErrorState } from '@/components/shared/placeholder-states'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'
import { fetchGlobalKeys } from '@/features/backup/api/app-keys-api'
import { GlobalAppKeysPage } from '@/features/backup/components/app-keys/global-app-keys-page'
import type { GlobalAppKey } from '@/features/backup/types/app-key'

export const Route = createFileRoute('/_auth/app-keys/')({
  staticData: {
    breadcrumb: 'App Keys',
    title: 'App Keys',
    description: 'Review and revoke authentication keys across all apps',
  },
  loader: async () => {
    const keysPromise = fetchGlobalKeys()
    return { keysPromise }
  },
  component: AppKeysRouteComponent,
  errorComponent: () => (
    <ErrorState message="Failed to load App Keys. Please try again." className="pt-4" />
  ),
})

function AppKeysRouteComponent() {
  const { keysPromise } = useLoaderData({ strict: false }) as {
    keysPromise: Promise<GlobalAppKey[]>
  }
  return <GlobalAppKeysPage keysPromise={keysPromise} />
}
