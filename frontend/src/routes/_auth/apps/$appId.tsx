import * as React from 'react'
import { DataTable } from '@/components/shared/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getColumns } from '@/routes/_auth/apps/-components/app-keys-columns'
import { CreateKeyDialog } from '@/routes/_auth/apps/-components/create-key-dialog'
import type { App, AppKeyMetadata, AppKeyMetadataResponse, AppResponse } from '@/types'
import { mapAppKeyResponse, mapAppResponse } from '@/types'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { revokeAppKey } from '@/services/revoke-app-key'

export const Route = createFileRoute('/_auth/apps/$appId')({
  staticData: {
    breadcrumb: (data: unknown) => {
      const loader = data as { app?: App } | undefined
      return loader?.app?.name ?? 'App Detail'
    },
  },
  loader: async ({ params: { appId } }) => {
    const appPromise = fetch(`/api/apps/${appId}`).then((res) => {
      if (!res.ok) throw new Error('Failed to fetch app')
      return res.json().then((data: AppResponse) => mapAppResponse(data)) as Promise<App>
    })
    const keysPromise = fetch(`/api/apps/${appId}/keys`).then((res) => {
      if (!res.ok) throw new Error('Failed to fetch keys')
      return res
        .json()
        .then((data: AppKeyMetadataResponse[]) => data.map(mapAppKeyResponse)) as Promise<
        AppKeyMetadata[]
      >
    })
    return { appPromise, keysPromise }
  },
  component: AppDetailPage,
  errorComponent: AppDetailErrorState,
})

function AppDetailLoadingState() {
  return (
    <div className="space-y-6 pt-4">
      <Skeleton className="h-8 w-48 rounded-none" />
      <div className="border p-6 space-y-4">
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
      <div className="border">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border-b p-4 last:border-b-0">
            <Skeleton className="h-4 w-full rounded-none" />
          </div>
        ))}
      </div>
    </div>
  )
}

function AppDetailErrorState() {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed py-12 pt-4">
      <p className="text-sm text-muted-foreground">Failed to load app details. Please try again.</p>
    </div>
  )
}

function KeysEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed py-12">
      <p className="text-sm text-muted-foreground">No keys yet</p>
    </div>
  )
}

function AppInfoSection({ app }: { app: App }) {
  const logoUrl = app.logoPath
    ? app.logoPath.startsWith('http')
      ? app.logoPath
      : `/${app.logoPath}`
    : `https://api.dicebear.com/10.x/identicon/svg?backgroundColor=ffffff&seed=${encodeURIComponent(app.name)}`

  return (
    <div className="border p-6 space-y-4">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center border bg-card overflow-hidden">
          <img src={logoUrl} alt={app.name} className="h-full w-full object-cover" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold tracking-tight truncate">{app.name}</h1>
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
  const { appPromise, keysPromise } = Route.useLoaderData() as {
    appPromise: Promise<App>
    keysPromise: Promise<AppKeyMetadata[]>
  }
  const { appId } = Route.useParams()
  const [createOpen, setCreateOpen] = React.useState(false)
  const [revokeTarget, setRevokeTarget] = React.useState<AppKeyMetadata | null>(null)
  const [revokeError, setRevokeError] = React.useState<string | null>(null)
  const abortControllerRef = React.useRef<AbortController | null>(null)

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort()
    }
  }, [])

  async function handleRevokeConfirm() {
    if (!revokeTarget) return

    setRevokeError(null)
    abortControllerRef.current = new AbortController()

    const result = await revokeAppKey({
      appId: Number(appId),
      keyId: revokeTarget.id,
      signal: abortControllerRef.current.signal,
    })
    abortControllerRef.current = null

    if (!result.success) {
      setRevokeError(result.error)
      return
    }

    setRevokeTarget(null)
    await router.invalidate()
  }

  function handleRevokeDialogOpenChange(open: boolean) {
    if (!open) {
      setRevokeTarget(null)
      setRevokeError(null)
    }
  }

  return (
    <div className="space-y-6 pt-4">
      <Await promise={appPromise} fallback={<AppDetailLoadingState />}>
        {(app) => (
          <>
            <AppInfoSection app={app as App} />
            <div className="space-y-4">
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                Create Key
              </Button>
              <CreateKeyDialog
                appId={Number(appId)}
                open={createOpen}
                onOpenChange={setCreateOpen}
              />
              <ConfirmDialog
                open={revokeTarget !== null}
                onOpenChange={handleRevokeDialogOpenChange}
                title="Revoke Key"
                description={`Are you sure you want to revoke the key labeled '${revokeTarget?.label ?? ''}'? The App using this key will no longer be able to authenticate.`}
                confirmText="Revoke"
                onConfirm={handleRevokeConfirm}
                error={revokeError}
              />
              <Await promise={keysPromise} fallback={<AppDetailLoadingState />}>
                {(keys) => {
                  const appKeys = keys as AppKeyMetadata[]
                  return appKeys.length === 0 ? (
                    <KeysEmptyState />
                  ) : (
                    <DataTable
                      columns={getColumns((key) => {
                        setRevokeTarget(key)
                        setRevokeError(null)
                      })}
                      data={appKeys}
                      searchableColumns={['label']}
                    />
                  )
                }}
              </Await>
            </div>
          </>
        )}
      </Await>
    </div>
  )
}
