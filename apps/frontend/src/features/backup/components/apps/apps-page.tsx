import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { deleteApp } from '../../api/apps-api'
import type { App } from '../../types/app'
import { RiAddLine } from '@remixicon/react'
import { Await, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { getColumns } from './columns'
import { AppModal } from './app-modal'

export interface AppsPageProps {
  appsPromise: Promise<App[]>
}

export function AppsPage({ appsPromise }: AppsPageProps) {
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
      toast.error(result.error || 'Failed to delete app')
      return
    }
    toast.success('App deleted successfully')
    await router.invalidate()
    setDeleteOpen(false)
    setAppToDelete(undefined)
  }

  usePageHeader({
    title: 'Apps',
    description: 'Manage client applications and backup schedules',
    action: {
      label: 'New App',
      icon: <RiAddLine />,
      onClick: handleCreate,
    },
  })

  return (
    <PageWrapper>
      <Await promise={appsPromise} fallback={<TableSkeleton columnWidths={['w-24', 'w-32']} />}>
        {(apps) =>
          apps.length === 0 ? (
            <EmptyState message="No apps found" />
          ) : (
            <DataTable
              actionMode="sticky"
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
    </PageWrapper>
  )
}
