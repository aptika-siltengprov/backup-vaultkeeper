import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { list, remove, testConnection } from '@/services/storage-targets-api'
import type { StorageTarget } from '@/types'
import { RiAddLine } from '@remixicon/react'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { getColumns } from './-components/columns'
import { StorageTargetModal } from './-components/storage-target-modal'

export const Route = createFileRoute('/_auth/storage-targets/')({
  staticData: {
    breadcrumb: 'Storage Targets',
    title: 'Storage Targets',
    description: 'Configure S3, SFTP, and local backup destinations',
  },
  loader: async () => {
    const targetsPromise = list()
    return { targetsPromise }
  },
  component: StorageTargetsPage,
  errorComponent: () => (
    <ErrorState message="Failed to load Storage Targets. Please try again." className="pt-4" />
  ),
})

function StorageTargetsPage() {
  const { targetsPromise } = Route.useLoaderData() as {
    targetsPromise: Promise<StorageTarget[]>
  }
  const router = useRouter()
  const [isModalOpen, setIsModalOpen] = React.useState(false)
  const [mode, setMode] = React.useState<'create' | 'edit'>('create')
  const [selectedTarget, setSelectedTarget] = React.useState<StorageTarget | undefined>(undefined)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [targetToDelete, setTargetToDelete] = React.useState<StorageTarget | undefined>(undefined)
  const [deleteError, setDeleteError] = React.useState<string | null>(null)
  const [testingId, setTestingId] = React.useState<number | undefined>(undefined)

  const handleCreate = () => {
    setMode('create')
    setSelectedTarget(undefined)
    setIsModalOpen(true)
  }

  const handleEdit = (target: StorageTarget) => {
    setMode('edit')
    setSelectedTarget(target)
    setIsModalOpen(true)
  }

  const handleDelete = (target: StorageTarget) => {
    setTargetToDelete(target)
    setDeleteError(null)
    setDeleteOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!targetToDelete) return
    setDeleteError(null)
    const result = await remove(targetToDelete.id)
    if (!result.success) {
      setDeleteError(result.error)
      toast.error(result.error || 'Failed to delete storage target')
      return
    }
    toast.success('Storage target deleted successfully')
    await router.invalidate()
    setDeleteOpen(false)
    setTargetToDelete(undefined)
  }

  const handleTestConnection = async (target: StorageTarget) => {
    setTestingId(target.id)
    try {
      const result = await testConnection(target.id)
      if (result.success) {
        toast.success(result.message)
      } else {
        toast.error(result.error)
      }
    } catch {
      toast.error('An unexpected error occurred')
    } finally {
      setTestingId(undefined)
    }
  }

  usePageHeader({
    title: 'Storage Targets',
    description: 'Configure S3, SFTP, and local backup destinations',
    action: {
      label: 'Add Target',
      icon: <RiAddLine />,
      onClick: handleCreate,
    },
  })

  return (
    <div className="space-y-6 pt-4">
      <Await
        promise={targetsPromise}
        fallback={
          <TableSkeleton columnWidths={['w-24', 'w-32', 'w-20', 'w-48', 'w-16']} className="pt-4" />
        }
      >
        {(targets) => {
          const list = targets as StorageTarget[]
          if (list.length === 0) {
            return (
              <EmptyState
                message="No Storage Targets found. Add your first storage target to get started."
                className="pt-4"
              />
            )
          }
          return (
            <DataTable
              columns={getColumns(handleEdit, handleDelete, handleTestConnection, testingId)}
              data={list}
              searchableColumns={['name']}
            />
          )
        }}
      </Await>

      <StorageTargetModal
        isOpen={isModalOpen}
        onOpenChange={setIsModalOpen}
        mode={mode}
        target={selectedTarget}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Storage Target"
        description={`Are you sure you want to delete "${targetToDelete?.name}"? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={handleDeleteConfirm}
        error={deleteError}
      />
    </div>
  )
}
