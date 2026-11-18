import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable } from '@/components/shared/data-table'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import {
  deleteStorageTarget as remove,
  testStorageTargetConnection as testConnection,
} from '../../api/storage-targets-api'
import type { StorageTarget } from '../../types/storage-target'
import { RiAddLine } from '@remixicon/react'
import { Await, useRouter } from '@tanstack/react-router'
import * as React from 'react'
import { toast } from 'sonner'
import { getColumns } from './columns'
import { StorageTargetModal } from './storage-target-modal'

export interface StorageTargetsPageProps {
  targetsPromise: Promise<StorageTarget[]>
}

export function StorageTargetsPage({ targetsPromise }: StorageTargetsPageProps) {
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

  const columns = React.useMemo(
    () => getColumns(handleEdit, handleDelete, handleTestConnection, testingId),
    [testingId],
  )

  return (
    <PageWrapper>
      <Await
        promise={targetsPromise}
        fallback={<TableSkeleton columnWidths={['w-12', 'w-24', 'w-32', 'w-20', 'w-48', 'w-16']} />}
      >
        {(targets) => {
          const list = targets as StorageTarget[]
          if (list.length === 0) {
            return (
              <EmptyState message="No Storage Targets found. Add your first storage target to get started." />
            )
          }
          return (
            <DataTable
              actionMode="sticky"
              columns={columns}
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
    </PageWrapper>
  )
}
