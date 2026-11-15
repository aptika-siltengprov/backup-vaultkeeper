import { FilterPill } from '@/components/shared/filter-pill'
import { SearchFilterPill } from '@/components/shared/search-filter-pill'
import { EmptyState } from '@/components/shared/placeholder-states'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_TYPE_LABELS } from '@/lib/task-constants'
import { updateTask } from '../../api/tasks-api'
import type { TaskPriority, TaskRecord, TaskStatus, TaskType } from '../../types/task'
import { RiFilter3Line } from '@remixicon/react'
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useMemo, useState, useCallback } from 'react'
import { buildEntityFilterOptions, type FilterOption } from './project-table-filters'
import { getProjectTableColumns } from './project-table-columns'

interface ProjectTableProps {
  tasks: TaskRecord[]
  isArchived: boolean
  onSelectTask: (task: TaskRecord) => void
}

export function ProjectTable({ tasks, isArchived, onSelectTask }: ProjectTableProps) {
  const router = useRouter()
  const [sorting, setSorting] = useState<SortingState>([{ id: 'taskNumber', desc: true }])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState<string[]>([])
  const [priorityFilter, setPriorityFilter] = useState<string[]>([])
  const [labelFilter, setLabelFilter] = useState<string[]>([])
  const [milestoneFilter, setMilestoneFilter] = useState<string[]>([])

  const labelOptions = useMemo<FilterOption[]>(
    () =>
      buildEntityFilterOptions(tasks, (task) => task.labels, {
        value: 'unlabeled',
        label: 'Unlabeled',
      }),
    [tasks],
  )

  const milestoneOptions = useMemo<FilterOption[]>(
    () =>
      buildEntityFilterOptions(tasks, (task) => (task.milestone ? [task.milestone] : []), {
        value: 'none',
        label: 'No milestone',
      }),
    [tasks],
  )

  const statusOptions = useMemo<FilterOption<TaskStatus>[]>(
    () => TASK_STATUSES.map((s) => ({ value: s.value, label: s.label })),
    [],
  )

  const typeOptions = useMemo<FilterOption<TaskType>[]>(
    () =>
      (['feature', 'bug', 'chore'] as TaskType[]).map((t) => ({
        value: t,
        label: TASK_TYPE_LABELS[t],
      })),
    [],
  )

  const priorityOptions = useMemo<FilterOption<TaskPriority>[]>(
    () =>
      (['none', 'low', 'medium', 'high'] as TaskPriority[]).map((p) => ({
        value: p,
        label: TASK_PRIORITY_LABELS[p],
      })),
    [],
  )

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter.length > 0 ||
    typeFilter.length > 0 ||
    priorityFilter.length > 0 ||
    labelFilter.length > 0 ||
    milestoneFilter.length > 0

  const clearFilters = () => {
    setSearch('')
    setStatusFilter([])
    setTypeFilter([])
    setPriorityFilter([])
    setLabelFilter([])
    setMilestoneFilter([])
  }

  const statusSet = useMemo(() => new Set(statusFilter), [statusFilter])
  const typeSet = useMemo(() => new Set(typeFilter), [typeFilter])
  const prioritySet = useMemo(() => new Set(priorityFilter), [priorityFilter])
  const labelSet = useMemo(() => new Set(labelFilter), [labelFilter])
  const milestoneSet = useMemo(() => new Set(milestoneFilter), [milestoneFilter])

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return tasks.filter((task) => {
      if (q) {
        const matchesKey = task.taskKey.toLowerCase().includes(q)
        const matchesTitle = task.title.toLowerCase().includes(q)
        if (!matchesKey && !matchesTitle) return false
      }
      if (statusSet.size > 0 && !statusSet.has(task.status)) return false
      if (typeSet.size > 0 && !typeSet.has(task.type)) return false
      if (prioritySet.size > 0 && !prioritySet.has(task.priority)) return false
      if (labelSet.size > 0) {
        const matchesUnlabeled = labelSet.has('unlabeled') && task.labels.length === 0
        const matchesLabel = task.labels.some((l) => labelSet.has(String(l.id)))
        if (!matchesUnlabeled && !matchesLabel) return false
      }
      if (milestoneSet.size > 0) {
        const matchesNone = milestoneSet.has('none') && task.milestone === null
        const matchesMilestone =
          task.milestone !== null && milestoneSet.has(String(task.milestone.id))
        if (!matchesNone && !matchesMilestone) return false
      }
      return true
    })
  }, [tasks, search, statusSet, typeSet, prioritySet, labelSet, milestoneSet])

  const handleInlineUpdate = useCallback(
    async (taskId: number, patch: { status?: TaskStatus; priority?: TaskPriority }) => {
      if (isArchived) return
      const result = await updateTask(taskId, patch)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      await router.invalidate()
    },
    [isArchived, router],
  )

  const columns = useMemo(
    () =>
      getProjectTableColumns({
        isArchived,
        statusOptions,
        priorityOptions,
        onInlineUpdate: handleInlineUpdate,
      }),
    [handleInlineUpdate, isArchived, priorityOptions, statusOptions],
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: filteredTasks,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  if (tasks.length === 0) {
    return <EmptyState message="No tasks in this project yet." />
  }

  return (
    <div className="space-y-3">
      <div role="region" aria-label="Task filters" className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <RiFilter3Line className="size-3.5" aria-hidden="true" />
          <span>Filter</span>
        </span>
        <SearchFilterPill
          title="Search tasks"
          placeholder="Search by title or key..."
          value={search}
          onChange={setSearch}
        />
        <FilterPill
          title="Status"
          options={statusOptions}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <FilterPill
          title="Type"
          options={typeOptions}
          value={typeFilter}
          onChange={setTypeFilter}
        />
        <FilterPill
          title="Priority"
          options={priorityOptions}
          value={priorityFilter}
          onChange={setPriorityFilter}
        />
        <FilterPill
          title="Label"
          options={labelOptions}
          value={labelFilter}
          onChange={setLabelFilter}
        />
        <FilterPill
          title="Milestone"
          options={milestoneOptions}
          value={milestoneFilter}
          onChange={setMilestoneFilter}
        />
        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-8 rounded-md text-xs text-muted-foreground"
          >
            Clear filters
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center text-xs text-muted-foreground"
                >
                  No tasks match the active filters.
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => onSelectTask(row.original)}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
