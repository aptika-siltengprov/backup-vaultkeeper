import { ErrorState } from '@/components/shared/placeholder-states'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'
import { listStorageTargets } from '@/features/backup/api/storage-targets-api'
import { StorageTargetsPage } from '@/features/backup/components/storage-targets/storage-targets-page'
import type { StorageTarget } from '@/features/backup/types/storage-target'

export const Route = createFileRoute('/_auth/storage-targets/')({
  staticData: {
    breadcrumb: 'Storage Targets',
    title: 'Storage Targets',
    description: 'Configure S3, SFTP, and local backup destinations',
  },
  loader: async () => {
    const targetsPromise = listStorageTargets()
    return { targetsPromise }
  },
  component: StorageTargetsRouteComponent,
  errorComponent: () => (
    <ErrorState message="Failed to load Storage Targets. Please try again." className="pt-4" />
  ),
})

function StorageTargetsRouteComponent() {
  const { targetsPromise } = useLoaderData({ strict: false }) as {
    targetsPromise: Promise<StorageTarget[]>
  }
  return <StorageTargetsPage targetsPromise={targetsPromise} />
}
