// modular-architecture exception: Interactive monitors fleet page with multi-facet filters, bulk operations, and dual table/card views.
import * as React from 'react'
import { Await, useRouter } from '@tanstack/react-router'
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
  type SortingState,
  type RowSelectionState,
} from '@tanstack/react-table'
import { toast } from 'sonner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTablePagination } from '@/components/shared/data-table-pagination'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { PageWrapper } from '@/components/shared/page-wrapper'
import { EmptyState, TableSkeleton } from '@/components/shared/placeholder-states'
import { usePageHeader } from '@/hooks/use-page-header'
import { RiAddLine } from '@remixicon/react'

import { getColumns } from './columns.js'
import { MonitorCard } from './monitor-card.js'
import { MonitorModal } from './monitor-modal.js'
import { BulkTagModal } from './bulk-tag-modal.js'
import { MonitorsFilterToolbar } from './monitors-filter-toolbar.js'
import { MonitorsBulkToolbar } from './monitors-bulk-toolbar.js'

import {
  bulkUptimeMonitors,
  deleteUptimeMonitor,
  pauseUptimeMonitor,
  resumeUptimeMonitor,
} from '../../api/uptime-monitors-api.js'
import type { UptimeMonitor, UptimeProject } from '../../types/index.js'

export interface UptimeMonitorsPageProps {
  dataPromise: Promise<{
    monitors: UptimeMonitor[]
    projects: UptimeProject[]
    tags: string[]
  }>
}

export function UptimeMonitorsPage({ dataPromise }: UptimeMonitorsPageProps) {
  return (
    <PageWrapper>
      <Await
        promise={dataPromise}
        fallback={<TableSkeleton rowCount={6} columnWidths={['w-36', 'w-20', 'w-48', 'w-24']} />}
      >
        {({ monitors, projects, tags }) => (
          <UptimeMonitorsContent
            initialMonitors={monitors}
            projects={projects}
            availableTags={tags}
          />
        )}
      </Await>
    </PageWrapper>
  )
}

function UptimeMonitorsContent({
  initialMonitors,
  projects,
  availableTags,
}: {
  initialMonitors: UptimeMonitor[]
  projects: UptimeProject[]
  availableTags: string[]
}) {
  const router = useRouter()
  const [viewMode, setViewMode] = React.useState<'table' | 'card'>('table')

  const [search, setSearch] = React.useState('')
  const [stateFilter, setStateFilter] = React.useState('ALL')
  const [projectFilter, setProjectFilter] = React.useState('ALL')
  const [serviceFilter, setServiceFilter] = React.useState('ALL')
  const [envFilter, setEnvFilter] = React.useState('ALL')
  const [typeFilter, setTypeFilter] = React.useState('ALL')
  const [tagFilter, setTagFilter] = React.useState('ALL')

  const [sorting, setSorting] = React.useState<SortingState>([])
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({})

  const [modalOpen, setModalOpen] = React.useState(false)
  const [editingMonitor, setEditingMonitor] = React.useState<UptimeMonitor | null>(null)
  const [deletingMonitor, setDeletingMonitor] = React.useState<UptimeMonitor | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  const [bulkDeleteOpen, setBulkDeleteOpen] = React.useState(false)
  const [isBulkDeleting, setIsBulkDeleting] = React.useState(false)
  const [bulkTagOpen, setBulkTagOpen] = React.useState(false)

  const environments = React.useMemo(() => {
    const set = new Set<string>()
    initialMonitors.forEach((m) => {
      if (m.environment) set.add(m.environment)
    })
    return Array.from(set).sort()
  }, [initialMonitors])

  const filteredMonitors = React.useMemo(() => {
    return initialMonitors.filter((m) => {
      if (search.trim()) {
        const q = search.toLowerCase().trim()
        const matchName = m.name.toLowerCase().includes(q)
        const matchUrl = m.targetUrl?.toLowerCase().includes(q)
        const matchHost = m.targetHost?.toLowerCase().includes(q)
        if (!matchName && !matchUrl && !matchHost) return false
      }
      if (stateFilter !== 'ALL' && m.state !== stateFilter) return false
      if (projectFilter !== 'ALL' && String(m.projectId) !== projectFilter) return false
      if (serviceFilter !== 'ALL' && String(m.serviceId) !== serviceFilter) return false
      if (envFilter !== 'ALL' && (m.environment || '').toLowerCase() !== envFilter.toLowerCase()) {
        return false
      }
      if (typeFilter !== 'ALL' && m.type !== typeFilter) return false
      if (tagFilter !== 'ALL' && (!m.tags || !m.tags.includes(tagFilter))) return false
      return true
    })
  }, [
    initialMonitors,
    search,
    stateFilter,
    projectFilter,
    serviceFilter,
    envFilter,
    typeFilter,
    tagFilter,
  ])

  const handleEdit = (monitor: UptimeMonitor) => {
    setEditingMonitor(monitor)
    setModalOpen(true)
  }

  const handleDelete = (monitor: UptimeMonitor) => {
    setDeletingMonitor(monitor)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingMonitor) return
    setIsDeleting(true)
    try {
      const res = await deleteUptimeMonitor(deletingMonitor.id)
      if (!res.success) {
        toast.error(res.error || 'Failed to delete monitor')
        return
      }
      toast.success('Monitor deleted successfully')
      setDeletingMonitor(null)
      await router.invalidate()
    } finally {
      setIsDeleting(false)
    }
  }

  const handleTogglePause = async (monitor: UptimeMonitor) => {
    const isPaused = monitor.isPaused || monitor.state === 'PAUSED'
    const res = isPaused
      ? await resumeUptimeMonitor(monitor.id)
      : await pauseUptimeMonitor(monitor.id)

    if (!res.success) {
      toast.error(res.error || (isPaused ? 'Failed to resume monitor' : 'Failed to pause monitor'))
      return
    }

    toast.success(isPaused ? 'Monitor resumed' : 'Monitor paused')
    await router.invalidate()
  }

  const columns = React.useMemo(
    () =>
      getColumns({
        onEdit: handleEdit,
        onDelete: handleDelete,
        onTogglePause: handleTogglePause,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filteredMonitors,
    columns,
    getRowId: (row) => String(row.id),
    state: { sorting, rowSelection },
    enableRowSelection: true,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  })

  const selectedMonitors = React.useMemo(() => {
    return initialMonitors.filter((m) => Boolean(rowSelection[String(m.id)]))
  }, [initialMonitors, rowSelection])
  const selectedIds = React.useMemo(() => selectedMonitors.map((m) => m.id), [selectedMonitors])

  const handleBulkAction = async (action: 'pause' | 'resume') => {
    if (selectedIds.length === 0) return
    const res = await bulkUptimeMonitors({ monitorIds: selectedIds, action })
    if (!res.success) {
      toast.error(res.error || `Failed to ${action} selected monitors`)
      return
    }
    toast.success(`Monitors ${action}d successfully`)
    setRowSelection({})
    await router.invalidate()
  }

  const handleBulkDeleteConfirm = async () => {
    if (selectedIds.length === 0) return
    setIsBulkDeleting(true)
    try {
      const res = await bulkUptimeMonitors({ monitorIds: selectedIds, action: 'delete' })
      if (!res.success) {
        toast.error(res.error || 'Failed to delete selected monitors')
        return
      }
      toast.success('Monitors deleted successfully')
      setRowSelection({})
      setBulkDeleteOpen(false)
      await router.invalidate()
    } finally {
      setIsBulkDeleting(false)
    }
  }

  const handleApplyBulkTags = async (tagsToSet: string[]) => {
    if (selectedIds.length === 0) return
    const res = await bulkUptimeMonitors({
      monitorIds: selectedIds,
      action: 'set_tags',
      tags: tagsToSet,
    })
    if (!res.success) {
      toast.error(res.error || 'Failed to update tags')
      return
    }
    toast.success('Tags updated successfully')
    setRowSelection({})
    await router.invalidate()
  }

  usePageHeader({
    title: 'Monitors',
    description: 'Global monitor fleet, monitor states, and bulk management',
    action: {
      label: 'New Monitor',
      icon: <RiAddLine />,
      onClick: () => {
        setEditingMonitor(null)
        setModalOpen(true)
      },
    },
  })

  return (
    <div className="space-y-4">
      <div className="p-3 border rounded-xl bg-card/60 space-y-3">
        <MonitorsFilterToolbar
          search={search}
          onSearchChange={setSearch}
          stateFilter={stateFilter}
          onStateFilterChange={setStateFilter}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          projectFilter={projectFilter}
          onProjectFilterChange={setProjectFilter}
          serviceFilter={serviceFilter}
          onServiceFilterChange={setServiceFilter}
          envFilter={envFilter}
          onEnvFilterChange={setEnvFilter}
          tagFilter={tagFilter}
          onTagFilterChange={setTagFilter}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          projects={projects}
          environments={environments}
          availableTags={availableTags}
        />

        <MonitorsBulkToolbar
          selectedCount={selectedIds.length}
          onBulkPause={() => handleBulkAction('pause')}
          onBulkResume={() => handleBulkAction('resume')}
          onOpenBulkTag={() => setBulkTagOpen(true)}
          onOpenBulkDelete={() => setBulkDeleteOpen(true)}
          onClearSelection={() => setRowSelection({})}
        />
      </div>

      {filteredMonitors.length === 0 ? (
        <EmptyState message="No monitors match the current filters." />
      ) : viewMode === 'table' ? (
        <div className="space-y-4">
          <div className="border rounded-xl overflow-hidden">
            <Table actionMode="sticky">
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <TableHead
                        key={header.id}
                        className={header.column.columnDef.meta?.className}
                      >
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id} data-state={row.getIsSelected() && 'selected'}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className={cell.column.columnDef.meta?.className}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DataTablePagination table={table} />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMonitors.map((m) => (
              <MonitorCard
                key={m.id}
                monitor={m}
                isSelected={Boolean(rowSelection[String(m.id)])}
                onSelect={(_, selected) => {
                  setRowSelection((prev) => ({
                    ...prev,
                    [String(m.id)]: selected,
                  }))
                }}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onTogglePause={handleTogglePause}
              />
            ))}
          </div>
        </div>
      )}

      {modalOpen && (
        <MonitorModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          projects={projects}
          monitor={editingMonitor}
        />
      )}

      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedIds.length} monitors`}
        description="Are you sure you want to delete these monitors? This action cannot be undone and will permanently remove their historical results and configurations."
        confirmText="Delete Monitors"
        onConfirm={handleBulkDeleteConfirm}
        loading={isBulkDeleting}
      />

      <ConfirmDialog
        open={Boolean(deletingMonitor)}
        onOpenChange={(open) => !open && setDeletingMonitor(null)}
        title={`Delete "${deletingMonitor?.name}"`}
        description="Are you sure you want to delete this monitor? All historical metrics and check data will be lost."
        confirmText="Delete Monitor"
        onConfirm={handleDeleteConfirm}
        loading={isDeleting}
      />

      <BulkTagModal
        open={bulkTagOpen}
        onOpenChange={setBulkTagOpen}
        selectedCount={selectedIds.length}
        onApply={handleApplyBulkTags}
      />
    </div>
  )
}
