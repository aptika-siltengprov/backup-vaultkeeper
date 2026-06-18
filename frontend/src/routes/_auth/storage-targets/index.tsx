import * as React from 'react'
import { DataTable } from '@/components/shared/data-table'
import { TableSkeleton, EmptyState, ErrorState } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import { fetchStorageTargets } from '@/services/fetch-storage-targets'
import type { StorageTarget } from '@/types'
import { Await, createFileRoute } from '@tanstack/react-router'
import { getColumns } from './-components/columns'
import { StorageTargetModal } from './-components/storage-target-modal'

export const Route = createFileRoute('/_auth/storage-targets/')({
  staticData: {
    breadcrumb: 'Storage Targets',
  },
  loader: async () => {
    const targetsPromise = fetchStorageTargets()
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
  const [isModalOpen, setIsModalOpen] = React.useState(false)
  const [mode, setMode] = React.useState<'create' | 'edit'>('create')
  const [selectedTarget, setSelectedTarget] = React.useState<StorageTarget | undefined>(undefined)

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

  return (
    <div className="space-y-6 pt-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">Storage Targets</h1>
        <Button onClick={handleCreate}>Add Target</Button>
      </div>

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
            <DataTable columns={getColumns(handleEdit)} data={list} searchableColumns={['name']} />
          )
        }}
      </Await>

      <StorageTargetModal
        isOpen={isModalOpen}
        onOpenChange={setIsModalOpen}
        mode={mode}
        target={selectedTarget}
      />
    </div>
  )
}
