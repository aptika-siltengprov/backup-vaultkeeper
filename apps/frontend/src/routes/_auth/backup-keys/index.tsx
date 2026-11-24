import { ErrorState } from '@/components/shared/placeholder-states'
import { fetchGlobalKeys, type GlobalAppKey } from '@/features/backup'
import { GlobalAppKeysPage } from '@/features/backup/components/app-keys/global-app-keys-page'
import { createFileRoute, useLoaderData } from '@tanstack/react-router'

export const Route = createFileRoute('/_auth/backup-keys/')({
  loader: async () => {
    const keysPromise = fetchGlobalKeys()
    return { keysPromise }
  },
  component: BackupKeysPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load backup keys. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function BackupKeysPage() {
  const { keysPromise } = useLoaderData({ strict: false }) as {
    keysPromise: Promise<GlobalAppKey[]>
  }
  return <GlobalAppKeysPage keysPromise={keysPromise} />
}
