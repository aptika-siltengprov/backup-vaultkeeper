import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { TableSkeleton, EmptyState } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { useRevokeKey } from '../../hooks/use-revoke-key'
import type { GlobalAppKey } from '../../types/app-key'
import { Await, useRouter } from '@tanstack/react-router'
import { getColumns } from './columns'

export interface GlobalAppKeysPageProps {
  keysPromise: Promise<GlobalAppKey[]>
}

export function GlobalAppKeysPage({ keysPromise }: GlobalAppKeysPageProps) {
  const router = useRouter()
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

  usePageHeader({
    title: 'Global Backup Keys',
    description: 'View and revoke backup API keys across all projects',
  })

  return (
    <PageWrapper>
      <Await
        promise={keysPromise}
        fallback={<TableSkeleton columnWidths={['w-24', 'w-32', 'w-20']} />}
      >
        {(keys) => {
          const appKeys = keys as GlobalAppKey[]
          return appKeys.length === 0 ? (
            <EmptyState message="No backup keys found" />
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
                description={`Are you sure you want to revoke the key labeled '${revokeTarget?.label ?? ''}'? The project using this key will no longer be able to authenticate.`}
                confirmText="Revoke"
                onConfirm={handleRevokeConfirm}
                error={revokeError}
                loading={loading}
              />
            </>
          )
        }}
      </Await>
    </PageWrapper>
  )
}
