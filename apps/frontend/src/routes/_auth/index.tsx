import { ErrorState } from '@/components/shared/placeholder-states'
import { BackupDashboardPage } from '@/features/backup/components/dashboard/backup-dashboard-page'
import { fetchDashboardStats } from '@/features/backup/api/backup-dashboard-api'
import { fetchApps } from '@/features/backup/api/apps-api'
import { list as listStorageTargets } from '@/features/backup/api/storage-targets-api'
import type { App, DashboardStats, StorageTarget } from '@/features/backup/types'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/')({
  staticData: {
    breadcrumb: 'Dashboard',
    title: 'Dashboard',
    description: 'Overview of your apps, storage targets, and recent backup jobs',
  },
  loader: async () => {
    const statsPromise = fetchDashboardStats()
    const appsPromise = fetchApps()
    const storageTargetsPromise = listStorageTargets()
    return { statsPromise, appsPromise, storageTargetsPromise }
  },
  component: DashboardRouteComponent,
  errorComponent: () => (
    <ErrorState message="Failed to load dashboard. Please try again." className="rounded-md pt-4" />
  ),
})

function DashboardRouteComponent() {
  const { statsPromise, appsPromise, storageTargetsPromise } = useLoaderData({
    strict: false,
  }) as {
    statsPromise: Promise<DashboardStats>
    appsPromise: Promise<App[]>
    storageTargetsPromise: Promise<StorageTarget[]>
  }
  return (
    <BackupDashboardPage
      statsPromise={statsPromise}
      appsPromise={appsPromise}
      storageTargetsPromise={storageTargetsPromise}
    />
  )
}
