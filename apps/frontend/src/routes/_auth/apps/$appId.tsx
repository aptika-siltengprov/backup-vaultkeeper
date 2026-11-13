import { ErrorState } from '@/components/shared/placeholder-states'
import { AppDetailPage } from '@/features/backup/components/apps/app-detail-page'
import { fetchAppKeys } from '@/features/backup/api/app-keys-api'
import { fetchApp } from '@/features/backup/api/apps-api'
import { listBackupJobs } from '@/features/backup/api/backup-jobs-api'
import type { App, AppKeyMetadata, BackupJob } from '@/features/backup/types'
import { createFileRoute, useLoaderData, useParams } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/apps/$appId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loaderData = data as { appPromise?: Promise<{ name: string }> } | undefined
      if (loaderData?.appPromise) {
        return loaderData.appPromise.then((app) => app.name ?? 'App Detail')
      }
      return 'App Detail'
    },
    title: 'App Detail',
    description: 'Application configuration, keys, and backup jobs',
  },
  loader: async ({ params: { appId } }) => {
    const id = Number(appId)
    const appPromise = fetchApp(id)
    const keysPromise = fetchAppKeys(id)
    const backupJobsPromise = listBackupJobs(id)
    return { appPromise, keysPromise, backupJobsPromise }
  },
  component: RouteComponent,
  errorComponent: () => (
    <ErrorState
      message="Failed to load app details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

function RouteComponent() {
  const { appId } = useParams({ strict: false }) as { appId: string }
  const { appPromise, keysPromise, backupJobsPromise } = useLoaderData({ strict: false }) as {
    appPromise: Promise<App>
    keysPromise: Promise<AppKeyMetadata[]>
    backupJobsPromise: Promise<BackupJob[]>
  }
  return (
    <AppDetailPage
      appId={Number(appId)}
      appPromise={appPromise}
      keysPromise={keysPromise}
      backupJobsPromise={backupJobsPromise}
    />
  )
}
