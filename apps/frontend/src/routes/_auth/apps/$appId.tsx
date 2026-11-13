import { getBaseKeyColumns } from '@/components/shared/app-key-columns'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { usePageHeader } from '@/hooks/use-page-header'
import { useRevokeKey } from '@/hooks/use-revoke-key'
import { getBackupColumns } from '@/routes/_auth/apps/-components/backup-columns'
import { CreateKeyDialog } from '@/routes/_auth/apps/-components/create-key-dialog'
import { RegenerateTriggerDialog } from '@/routes/_auth/apps/-components/regenerate-trigger-dialog'
import { TriggerBackupDialog } from '@/routes/_auth/apps/-components/trigger-backup-dialog'
import { fetchAppKeys } from '@/services/fetch-app-keys'
import { fetchApp } from '@/services/fetch-apps'
import { listBackupJobs } from '@/services/list-backup-jobs'
import { list as listStorageTargets } from '@/services/storage-targets-api'
import type { App, AppKeyMetadata, BackupJob, StorageTarget } from '@/types'
import { RiAddLine, RiPlayLine, RiRestartLine } from '@remixicon/react'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import * as React from 'react'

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
  component: AppDetailPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load app details. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

function AppDetailLoadingState() {
  return (
    <div className="space-y-6 pt-4">
      <Skeleton className="h-8 w-48 rounded-none" />
      <div className="rounded-md border p-6 space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-none" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-40 rounded-none" />
            <Skeleton className="h-4 w-60 rounded-none" />
          </div>
        </div>
        <Skeleton className="h-4 w-full rounded-none" />
        <Skeleton className="h-4 w-3/4 rounded-none" />
      </div>
      <Skeleton className="h-10 w-28 rounded-none" />
      <div className="rounded-md border">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <Skeleton className="h-4 w-full rounded-none" />
          </div>
        ))}
      </div>
    </div>
  )
}

function AppInfoSection({ app }: { app: App }) {
  usePageHeader({
    title: app.name,
    description: app.description || app.url,
  })

  const logoUrl = app.logoPath
    ? app.logoPath.startsWith('http')
      ? app.logoPath
      : `/${app.logoPath}`
    : `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed=${encodeURIComponent(app.name)}`

  return (
    <div className="rounded-md border p-6 space-y-4">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center border bg-card overflow-hidden">
          <img src={logoUrl} alt={app.name} className="h-full w-full object-cover" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold tracking-tight truncate">{app.name}</h2>
            <Badge variant={app.status === 'active' ? 'success' : 'muted'}>{app.status}</Badge>
          </div>
          <a
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-primary hover:underline font-medium"
          >
            {app.url}
          </a>
        </div>
      </div>
      {app.description && <p className="text-sm text-muted-foreground">{app.description}</p>}
      {app.defaultStorageTarget && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Default Storage Target:</span>
          <span>{app.defaultStorageTarget.name}</span>
          <Badge variant={app.defaultStorageTarget.status === 'active' ? 'success' : 'muted'}>
            {app.defaultStorageTarget.status === 'active' ? 'Active' : 'Inactive'}
          </Badge>
        </div>
      )}
      {app.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {app.tags.map((tag) => (
            <Badge key={tag} variant="secondary" size="sm">
              {tag}
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}

function AppDetailPage() {
  const router = useRouter()
  const { appPromise, keysPromise, backupJobsPromise } = Route.useLoaderData() as {
    appPromise: Promise<App>
    keysPromise: Promise<AppKeyMetadata[]>
    backupJobsPromise: Promise<BackupJob[]>
  }
  const { appId } = Route.useParams()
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
    getAppId: () => Number(appId),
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
    <div className="space-y-6 pt-4">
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
                <CreateKeyDialog
                  appId={Number(appId)}
                  open={createOpen}
                  onOpenChange={setCreateOpen}
                />
                <RegenerateTriggerDialog
                  appId={Number(appId)}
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
                      <EmptyState message="No keys yet" className="rounded-md" />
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
                <div className="flex items-center justify-between border p-6 bg-card">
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
                      <EmptyState message="No backup history yet." className="rounded-md" />
                    ) : (
                      <DataTable
                        columns={getBackupColumns(Number(appId), () => router.invalidate())}
                        data={backupJobs}
                      />
                    )
                  }}
                </Await>
              </div>
            </>
          )
        }}
      </Await>
    </div>
  )
}
