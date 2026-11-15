import { getBaseKeyColumns } from '@/components/shared/app-key-columns'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useRevokeKey } from '../../hooks/use-revoke-key'
import { listStorageTargets } from '../../api/storage-targets-api'
import type { App, AppKeyMetadata, BackupJob, StorageTarget } from '../../types'
import { AppInfoSection } from './app-info-section'
import { getBackupColumns } from './backup-columns'
import { CreateKeyDialog } from './create-key-dialog'
import { RegenerateTriggerDialog } from './regenerate-trigger-dialog'
import { TriggerBackupDialog } from './trigger-backup-dialog'
import { RiAddLine, RiPlayLine, RiRestartLine } from '@remixicon/react'
import { Await, useRouter } from '@tanstack/react-router'
import * as React from 'react'

export interface AppDetailPageProps {
  appId: number
  appPromise: Promise<App>
  keysPromise: Promise<AppKeyMetadata[]>
  backupJobsPromise: Promise<BackupJob[]>
}

export function AppDetailLoadingState() {
  return (
    <PageWrapper>
      <Skeleton className="h-8 w-48 rounded-md" />
      <div className="rounded-xl border bg-card p-6 space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-40 rounded-md" />
            <Skeleton className="h-4 w-60 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-4 w-full rounded-md" />
        <Skeleton className="h-4 w-3/4 rounded-md" />
      </div>
      <Skeleton className="h-10 w-28 rounded-md" />
      <div className="rounded-xl border overflow-hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <Skeleton className="h-4 w-full rounded-md" />
          </div>
        ))}
      </div>
    </PageWrapper>
  )
}

export function AppDetailPage({
  appId,
  appPromise,
  keysPromise,
  backupJobsPromise,
}: AppDetailPageProps) {
  const router = useRouter()
  const [createOpen, setCreateOpen] = React.useState(false)
  const [triggerRegenOpen, setTriggerRegenOpen] = React.useState(false)
  const [triggerOpen, setTriggerOpen] = React.useState(false)
  const [storageTargets, setStorageTargets] = React.useState<StorageTarget[]>([])

  const {
    revokeTarget,
    revokeError,
    loading,
    initiateRevoke,
    handleRevokeConfirm,
    handleRevokeDialogOpenChange,
  } = useRevokeKey<AppKeyMetadata>({
    onSuccess: () => router.invalidate(),
    getAppId: () => appId,
  })

  React.useEffect(() => {
    let active = true
    listStorageTargets()
      .then((targets) => {
        if (active) {
          setStorageTargets(targets)
        }
      })
      .catch((err) => {
        console.error('Failed to load storage targets:', err)
      })
    return () => {
      active = false
    }
  }, [])

  const activeTargets = React.useMemo(() => {
    return storageTargets.filter((t) => t.status === 'active')
  }, [storageTargets])

  return (
    <PageWrapper>
      <Await promise={appPromise} fallback={<AppDetailLoadingState />}>
        {(app) => {
          const isTriggerDisabled = !app.defaultStorageTargetId && activeTargets.length === 0
          return (
            <>
              <AppInfoSection app={app as App} />
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Button onClick={() => setCreateOpen(true)}>
                    <RiAddLine />
                    Create Key
                  </Button>
                  <Button variant="outline" onClick={() => setTriggerRegenOpen(true)}>
                    <RiRestartLine />
                    Regenerate Trigger Token
                  </Button>
                </div>
                <CreateKeyDialog appId={appId} open={createOpen} onOpenChange={setCreateOpen} />
                <RegenerateTriggerDialog
                  appId={appId}
                  open={triggerRegenOpen}
                  onOpenChange={setTriggerRegenOpen}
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
                <Await promise={keysPromise} fallback={<AppDetailLoadingState />}>
                  {(keys) => {
                    const appKeys = keys as AppKeyMetadata[]
                    return appKeys.length === 0 ? (
                      <EmptyState message="No keys yet" className="rounded-xl" />
                    ) : (
                      <DataTable
                        columns={getBaseKeyColumns<AppKeyMetadata>((key) => {
                          initiateRevoke(key)
                        })}
                        data={appKeys}
                        searchableColumns={['label']}
                      />
                    )
                  }}
                </Await>
              </div>

              {/* Backups Section */}
              <div className="space-y-4 border-t pt-6">
                <h2 className="text-lg font-semibold tracking-tight">Backups</h2>
                <div className="flex items-center justify-between rounded-xl border p-6 bg-card">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Trigger Backup</p>
                    <p className="text-xs text-muted-foreground">
                      Manually command this app to start a backup run.
                    </p>
                  </div>
                  <Button onClick={() => setTriggerOpen(true)} disabled={isTriggerDisabled}>
                    <RiPlayLine className="h-4 w-4" />
                    Trigger Backup
                  </Button>
                </div>

                <TriggerBackupDialog
                  app={app as App}
                  activeTargets={activeTargets}
                  open={triggerOpen}
                  onOpenChange={setTriggerOpen}
                  onSuccess={() => {
                    setTriggerOpen(false)
                    router.invalidate()
                  }}
                />

                <Await promise={backupJobsPromise}>
                  {(jobs) => {
                    const backupJobs = jobs as BackupJob[]
                    return backupJobs.length === 0 ? (
                      <EmptyState message="No backup history yet." className="rounded-xl" />
                    ) : (
                      <DataTable
                        columns={getBackupColumns(appId, () => router.invalidate())}
                        data={backupJobs}
                        actionMode="sticky"
                      />
                    )
                  }}
                </Await>
              </div>
            </>
          )
        }}
      </Await>
    </PageWrapper>
  )
}
