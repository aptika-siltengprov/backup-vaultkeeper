import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { getColumns } from '@/routes/_auth/apps/-components/columns'
import { deleteApp } from '@/services/delete-app'
import type { App, AppResponse } from '@/types'
import { mapAppResponse } from '@/types'
import { RiAddLine } from '@remixicon/react'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { AppModal } from './-components/app-modal'

export const Route = createFileRoute('/_auth/apps/')({
  staticData: {
    breadcrumb: 'Apps',
  },
  loader: async () => {
    // Kick off fetch but don't await — deferred data loading pattern
    const appsPromise = fetch('/api/apps').then((res) => {
      if (!res.ok) throw new Error('Failed to fetch apps')
      return res.json().then((data: AppResponse[]) => data.map(mapAppResponse)) as Promise<App[]>
    })
    return { appsPromise }
  },
  component: AppsPage,
  errorComponent: () => <ErrorState message="Failed to load apps. Please try again." />,
})

function AppsPage() {
  const { appsPromise } = Route.useLoaderData()
  const router = useRouter()
  const [isOpen, setIsOpen] = React.useState(false)
  const [mode, setMode] = React.useState<'create' | 'edit'>('create')
  const [selectedApp, setSelectedApp] = React.useState<App | undefined>(undefined)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [appToDelete, setAppToDelete] = React.useState<App | undefined>(undefined)
  const [deleteError, setDeleteError] = React.useState<string | null>(null)

  const handleCreate = () => {
    setMode('create')
    setSelectedApp(undefined)
    setIsOpen(true)
  }

  const handleEdit = (app: App) => {
    setMode('edit')
    setSelectedApp(app)
    setIsOpen(true)
  }

  const handleDelete = (app: App) => {
    setAppToDelete(app)
    setDeleteError(null)
    setDeleteOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!appToDelete) return
    setDeleteError(null)
    const result = await deleteApp({ appId: appToDelete.id })
    if (!result.success) {
      setDeleteError(result.error)
      return
    }
    await router.invalidate()
    setDeleteOpen(false)
    setAppToDelete(undefined)
  }

  return (
    <div className="space-y-6 pt-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">Apps</h1>
        <Button onClick={handleCreate}>
          <RiAddLine />
          New App
        </Button>
      </div>
      <Await promise={appsPromise} fallback={<TableSkeleton columnWidths={['w-24', 'w-32']} />}>
        {(apps) =>
          apps.length === 0 ? (
            <EmptyState message="No apps found" />
          ) : (
            <DataTable
              columns={getColumns(handleEdit, handleDelete)}
              data={apps}
              searchableColumns={['name', 'description', 'tags']}
            />
          )
        }
      </Await>
      <AppModal isOpen={isOpen} onOpenChange={setIsOpen} mode={mode} app={selectedApp} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete App"
        description={`Are you sure you want to delete ${appToDelete?.name}? This cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={handleDeleteConfirm}
        error={deleteError}
      />
    </div>
  )
}
