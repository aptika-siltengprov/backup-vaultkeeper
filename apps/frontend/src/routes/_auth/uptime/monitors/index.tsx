import * as React from 'react'
import { Await, createFileRoute, useRouter } from '@tanstack/react-router'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { EmptyState, ErrorState, TableSkeleton } from '@/components/shared/placeholder-states'
import { getColumns } from './-components/columns'
import { MonitorCard } from './-components/monitor-card'
import { MonitorModal } from './-components/monitor-modal'
import { BulkTagModal } from './-components/bulk-tag-modal'
import { fetchUptimeMonitors } from '@/services/fetch-uptime-monitors'
import { fetchUptimeProjects } from '@/services/fetch-uptime-projects'
import { fetchUptimeTags } from '@/services/fetch-uptime-tags'
import { pauseUptimeMonitor } from '@/services/pause-uptime-monitor'
import { resumeUptimeMonitor } from '@/services/resume-uptime-monitor'
import { deleteUptimeMonitor } from '@/services/delete-uptime-monitor'
import { bulkUptimeMonitors } from '@/services/bulk-uptime-monitors'
import type { UptimeMonitor, UptimeProject } from '@/types/uptime'
import {
  RiAddLine,
  RiDeleteBinLine,
  RiTableLine,
  RiLayoutGridLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
  RiPriceTag3Line,
  RiSearchLine,
} from '@remixicon/react'

export const Route = createFileRoute('/_auth/uptime/monitors/')({
  loader: () => {
    const dataPromise = Promise.all([
      fetchUptimeMonitors(),
      fetchUptimeProjects(),
      fetchUptimeTags(),
    ]).then(([monitors, projects, tags]) => ({
      monitors,
      projects,
      tags,
    }))
    return { dataPromise }
  },
  component: UptimeMonitorsPage,
  errorComponent: () => (
    <ErrorState
      message="Failed to load uptime monitors. Please try again."
      className="rounded-md pt-4"
    />
  ),
})

export function UptimeMonitorsPage() {
  const { dataPromise } = Route.useLoaderData() as {
    dataPromise: Promise<{
      monitors: UptimeMonitor[]
      projects: UptimeProject[]
      tags: string[]
    }>
  }

  return (
    <div className="space-y-6 pt-4">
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
    </div>
  )
}

interface ContentProps {
  initialMonitors: UptimeMonitor[]
  projects: UptimeProject[]
  availableTags: string[]
}

function UptimeMonitorsContent({ initialMonitors, projects, availableTags }: ContentProps) {
  const router = useRouter()
  const [viewMode, setViewMode] = React.useState<'table' | 'card'>('table')

  // Multi-facet filters
  const [search, setSearch] = React.useState('')
  const [stateFilter, setStateFilter] = React.useState<string>('ALL')
  const [projectFilter, setProjectFilter] = React.useState<string>('ALL')
  const [serviceFilter, setServiceFilter] = React.useState<string>('ALL')
  const [envFilter, setEnvFilter] = React.useState<string>('ALL')
  const [typeFilter, setTypeFilter] = React.useState<string>('ALL')
  const [tagFilter, setTagFilter] = React.useState<string>('ALL')

  // Table state
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({})

  // Modals
  const [modalOpen, setModalOpen] = React.useState(false)
  const [editingMonitor, setEditingMonitor] = React.useState<UptimeMonitor | null>(null)
  const [deletingMonitor, setDeletingMonitor] = React.useState<UptimeMonitor | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)

  // Bulk actions
  const [bulkDeleteOpen, setBulkDeleteOpen] = React.useState(false)
  const [isBulkDeleting, setIsBulkDeleting] = React.useState(false)
  const [bulkTagOpen, setBulkTagOpen] = React.useState(false)

  // Project -> Services mapping
  const selectedProject = projects.find((p) => String(p.id) === projectFilter)
  const servicesList = selectedProject?.services || []

  // Extract distinct environments from monitors
  const environments = React.useMemo(() => {
    const set = new Set<string>()
    initialMonitors.forEach((m) => {
      if (m.environment) set.add(m.environment)
    })
    return Array.from(set).sort()
  }, [initialMonitors])

  // Filtered monitors list
  const filteredMonitors = React.useMemo(() => {
    return initialMonitors.filter((m) => {
      // Search text
      if (search.trim()) {
        const q = search.toLowerCase().trim()
        const matchName = m.name.toLowerCase().includes(q)
        const matchUrl = m.targetUrl?.toLowerCase().includes(q)
        const matchHost = m.targetHost?.toLowerCase().includes(q)
        if (!matchName && !matchUrl && !matchHost) return false
      }

      // State filter
      if (stateFilter !== 'ALL' && m.state !== stateFilter) return false

      // Project filter
      if (projectFilter !== 'ALL' && String(m.projectId) !== projectFilter) return false

      // Service filter
      if (serviceFilter !== 'ALL' && String(m.serviceId) !== serviceFilter) return false

      // Environment filter
      if (envFilter !== 'ALL' && (m.environment || '').toLowerCase() !== envFilter.toLowerCase()) {
        return false
      }

      // Type filter
      if (typeFilter !== 'ALL' && m.type !== typeFilter) return false

      // Tag filter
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

  // Handlers for single actions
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

  // Columns definition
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

  // React Table instance
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filteredMonitors,
    columns,
    getRowId: (row) => String(row.id),
    state: {
      sorting,
      rowSelection,
    },
    enableRowSelection: true,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 15,
      },
    },
  })

  // Selected monitors mapped to stable IDs
  const selectedMonitors = React.useMemo(() => {
    return initialMonitors.filter((m) => Boolean(rowSelection[String(m.id)]))
  }, [initialMonitors, rowSelection])
  const selectedIds = React.useMemo(() => selectedMonitors.map((m) => m.id), [selectedMonitors])
  // Bulk actions handlers
  const handleBulkAction = async (action: 'pause' | 'resume') => {
    if (selectedIds.length === 0) return
    const res = await bulkUptimeMonitors({
      monitorIds: selectedIds,
      action,
    })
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
      const res = await bulkUptimeMonitors({
        monitorIds: selectedIds,
        action: 'delete',
      })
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

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Monitors</h1>
          <p className="text-xs text-muted-foreground">
            Global monitor fleet, monitor states, and bulk management
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className="inline-flex rounded-md border p-0.5 bg-muted/40">
            <Button
              type="button"
              variant={viewMode === 'table' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label="Table view"
              onClick={() => setViewMode('table')}
              className="h-7 w-7"
            >
              <RiTableLine className="size-4" />
            </Button>
            <Button
              type="button"
              variant={viewMode === 'card' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label="Card view"
              onClick={() => setViewMode('card')}
              className="h-7 w-7"
            >
              <RiLayoutGridLine className="size-4" />
            </Button>
          </div>

          <Button
            size="sm"
            onClick={() => {
              setEditingMonitor(null)
              setModalOpen(true)
            }}
            className="gap-1.5"
          >
            <RiAddLine className="size-4" />
            New Monitor
          </Button>
        </div>
      </div>

      {/* Multi-facet Filter Toolbar */}
      <div className="p-3 border rounded bg-card/60 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <RiSearchLine className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              placeholder="Search monitors by name or target..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-xs"
              aria-label="Search monitors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* State filter */}
            <select
              aria-label="Filter by State"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="flex h-8 rounded border border-input bg-background px-2 py-1 text-xs"
            >
              <option value="ALL">All States</option>
              <option value="UP">UP</option>
              <option value="DEGRADED">DEGRADED</option>
              <option value="DOWN">DOWN</option>
              <option value="UNKNOWN">UNKNOWN</option>
              <option value="PAUSED">PAUSED</option>
            </select>

            {/* Type filter */}
            <select
              aria-label="Filter by Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="flex h-8 rounded border border-input bg-background px-2 py-1 text-xs"
            >
              <option value="ALL">All Types</option>
              <option value="http">HTTP</option>
              <option value="tcp">TCP</option>
              <option value="dns">DNS</option>
              <option value="ssl">SSL</option>
            </select>

            {/* Project filter */}
            <select
              aria-label="Filter by Project"
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value)
                setServiceFilter('ALL')
              }}
              className="flex h-8 rounded border border-input bg-background px-2 py-1 text-xs max-w-[140px]"
            >
              <option value="ALL">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Service filter */}
            {projectFilter !== 'ALL' && servicesList.length > 0 && (
              <select
                aria-label="Filter by Service"
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value)}
                className="flex h-8 rounded border border-input bg-background px-2 py-1 text-xs max-w-[140px]"
              >
                <option value="ALL">All Services</option>
                {servicesList.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            {/* Environment filter */}
            {environments.length > 0 && (
              <select
                aria-label="Filter by Environment"
                value={envFilter}
                onChange={(e) => setEnvFilter(e.target.value)}
                className="flex h-8 rounded border border-input bg-background px-2 py-1 text-xs"
              >
                <option value="ALL">All Envs</option>
                {environments.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            )}

            {/* Tag filter */}
            {availableTags.length > 0 && (
              <select
                aria-label="Filter by Tag"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="flex h-8 rounded border border-input bg-background px-2 py-1 text-xs"
              >
                <option value="ALL">All Tags</option>
                {availableTags.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Multi-select Bulk Actions Toolbar */}
        {selectedIds.length > 0 && (
          <div className="flex items-center justify-between p-2 rounded bg-muted/40 border text-xs">
            <span className="font-medium text-foreground">
              {selectedIds.length} {selectedIds.length === 1 ? 'monitor' : 'monitors'} selected
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleBulkAction('pause')}
                className="h-7 text-xs gap-1"
              >
                <RiPauseCircleLine className="size-3.5" />
                Bulk Pause
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleBulkAction('resume')}
                className="h-7 text-xs gap-1"
              >
                <RiPlayCircleLine className="size-3.5" />
                Bulk Resume
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBulkTagOpen(true)}
                className="h-7 text-xs gap-1"
              >
                <RiPriceTag3Line className="size-3.5" />
                Edit Tags
              </Button>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setBulkDeleteOpen(true)}
                className="h-7 text-xs gap-1"
              >
                <RiDeleteBinLine className="size-3.5" />
                Bulk Delete
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRowSelection({})}
                className="h-7 text-xs text-muted-foreground"
              >
                Clear
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content: Table or Cards */}
      {filteredMonitors.length === 0 ? (
        <EmptyState message="No monitors match the current filters." />
      ) : viewMode === 'table' ? (
        <div className="space-y-4">
          <div className="border rounded">
            <Table>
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
        /* Card View */
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredMonitors.map((m) => {
              const isSelected = Boolean(rowSelection[String(m.id)])
              return (
                <MonitorCard
                  key={m.id}
                  monitor={m}
                  isSelected={isSelected}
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
              )
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Monitor Modal */}
      {modalOpen && (
        <MonitorModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          projects={projects}
          monitor={editingMonitor}
        />
      )}

      {/* Bulk Delete Confirmation Dialog */}
      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedIds.length} monitors`}
        description="Are you sure you want to delete these monitors? This action cannot be undone and will permanently remove their historical results and configurations."
        confirmText="Delete Monitors"
        onConfirm={handleBulkDeleteConfirm}
        loading={isBulkDeleting}
      />

      {/* Single Monitor Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingMonitor)}
        onOpenChange={(open) => !open && setDeletingMonitor(null)}
        title={`Delete "${deletingMonitor?.name}"`}
        description="Are you sure you want to delete this monitor? All historical metrics and check data will be lost."
        confirmText="Delete Monitor"
        onConfirm={handleDeleteConfirm}
        loading={isDeleting}
      />

      {/* Bulk Tag Modal */}
      <BulkTagModal
        open={bulkTagOpen}
        onOpenChange={setBulkTagOpen}
        selectedCount={selectedIds.length}
        onApply={handleApplyBulkTags}
      />
    </div>
  )
}
