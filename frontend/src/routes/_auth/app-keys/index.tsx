import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { TableSkeleton, EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { useRevokeKey } from '@/hooks/use-revoke-key'
import type { GlobalAppKey, GlobalAppKeyResponse } from '@/types'
import { mapGlobalAppKeyResponse } from '@/types'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import { getColumns } from './-components/columns'

export const Route = createFileRoute('/_auth/app-keys/')({
  staticData: {
    breadcrumb: 'App Keys',
  },
  loader: async () => {
    const keysPromise = fetch('/api/app-keys').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch app keys')
      return res
        .json()
        .then((data: GlobalAppKeyResponse[]) => data.map(mapGlobalAppKeyResponse)) as Promise<
        GlobalAppKey[]
      >
    })
    return { keysPromise }
  },
  component: AppKeysPage,
  errorComponent: () => (
    <ErrorState message="Failed to load App Keys. Please try again." className="pt-4" />
  ),
})

function AppKeysPage() {
  const router = useRouter()
  const { keysPromise } = Route.useLoaderData() as {
    keysPromise: Promise<GlobalAppKey[]>
  }
  const {
    revokeTarget,
    revokeError,
    loading,
    initiateRevoke,
    handleRevokeConfirm,
    handleRevokeDialogOpenChange,
  } = useRevokeKey<GlobalAppKey>({
    onSuccess: () => router.invalidate(),
    getAppId: (key) => key.appId,
  })

  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-xl font-bold tracking-tight">App Keys</h1>
      <Await
        promise={keysPromise}
        fallback={<TableSkeleton columnWidths={['w-24', 'w-32', 'w-20']} className="pt-4" />}
      >
        {(keys) => {
          const appKeys = keys as GlobalAppKey[]
          return appKeys.length === 0 ? (
            <EmptyState message="No App Keys found" className="pt-4" />
          ) : (
            <>
              <DataTable
                columns={getColumns((key) => {
                  initiateRevoke(key)
                })}
                data={appKeys}
                searchableColumns={['appName', 'label']}
              />
              <ConfirmDialog
                open={revokeTarget !== null}
                onOpenChange={handleRevokeDialogOpenChange}
                title="Revoke Key"
                description={`Are you sure you want to revoke the key labeled '${revokeTarget?.label ?? ''}'? The App using this key will no longer be able to authenticate.`}
                confirmText="Revoke"
                onConfirm={handleRevokeConfirm}
                error={revokeError}
                loading={loading}
              />
            </>
          )
        }}
      </Await>
    </div>
  )
}
