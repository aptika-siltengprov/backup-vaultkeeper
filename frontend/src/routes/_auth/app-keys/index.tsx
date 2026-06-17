import { DataTable } from '@/components/shared/data-table'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { useRevokeKey } from '@/hooks/use-revoke-key'
import type { GlobalAppKey, GlobalAppKeyResponse } from '@/types'
import { mapGlobalAppKeyResponse } from '@/types'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import { getColumns } from './-components/columns'

export const Route = createFileRoute('/_auth/app-keys/')({
  staticData: {
    breadcrumb: 'Api Keys',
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
  errorComponent: AppKeysErrorState,
})

function AppKeysLoadingState() {
  return (
    <div className="flex flex-col gap-4 pt-4">
      <div className="rounded-md border">
        <div className="border-b p-4">
          <div className="flex gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-20" />
          </div>
        </div>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <div className="flex gap-4">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function AppKeysEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-12 pt-4">
      <p className="text-sm text-muted-foreground">No API keys found</p>
    </div>
  )
}

function AppKeysErrorState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-12 pt-4">
      <p className="text-sm text-muted-foreground">Failed to load API keys. Please try again.</p>
    </div>
  )
}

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
      <h1 className="text-xl font-bold tracking-tight">Api Keys</h1>
      <Await promise={keysPromise} fallback={<AppKeysLoadingState />}>
        {(keys) => {
          const appKeys = keys as GlobalAppKey[]
          return appKeys.length === 0 ? (
            <AppKeysEmptyState />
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
