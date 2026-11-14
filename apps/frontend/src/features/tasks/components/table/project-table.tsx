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
import {
  buildEntityFilterOptions,
  FilterMultiSelect,
  toggleSetValue,
  type FilterOption,
} from './project-table-filters'
import { getProjectTableColumns } from './project-table-columns'

interface ProjectTableProps {
  tasks: TaskRecord[]
  isArchived: boolean
  onSelectTask: (task: TaskRecord) => void
}

export function ProjectTable({ tasks, isArchived, onSelectTask }: ProjectTableProps) {
  const router = useRouter()
  const [sorting, setSorting] = useState<SortingState>([{ id: 'taskNumber', desc: true }])
  const [statusFilter, setStatusFilter] = useState<Set<TaskStatus>>(() => new Set())
  const [typeFilter, setTypeFilter] = useState<Set<TaskType>>(() => new Set())
  const [priorityFilter, setPriorityFilter] = useState<Set<TaskPriority>>(() => new Set())
  const [labelFilter, setLabelFilter] = useState<Set<string>>(() => new Set())
  const [milestoneFilter, setMilestoneFilter] = useState<Set<string>>(() => new Set())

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
    statusFilter.size > 0 ||
    typeFilter.size > 0 ||
    priorityFilter.size > 0 ||
    labelFilter.size > 0 ||
    milestoneFilter.size > 0

  const clearFilters = () => {
    setStatusFilter(new Set())
    setTypeFilter(new Set())
    setPriorityFilter(new Set())
    setLabelFilter(new Set())
    setMilestoneFilter(new Set())
  }

  const filteredTasks = useMemo(
    () =>
      tasks.filter((task) => {
        if (statusFilter.size > 0 && !statusFilter.has(task.status)) return false
        if (typeFilter.size > 0 && !typeFilter.has(task.type)) return false
        if (priorityFilter.size > 0 && !priorityFilter.has(task.priority)) return false
        if (labelFilter.size > 0) {
          const matchesUnlabeled = labelFilter.has('unlabeled') && task.labels.length === 0
          const matchesLabel = task.labels.some((l) => labelFilter.has(String(l.id)))
          if (!matchesUnlabeled && !matchesLabel) return false
        }
        if (milestoneFilter.size > 0) {
          const matchesNone = milestoneFilter.has('none') && task.milestone === null
          const matchesMilestone =
            task.milestone !== null && milestoneFilter.has(String(task.milestone.id))
          if (!matchesNone && !matchesMilestone) return false
        }
        return true
      }),
    [tasks, statusFilter, typeFilter, priorityFilter, labelFilter, milestoneFilter],
  )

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
        <FilterMultiSelect
          label="Status"
          options={statusOptions}
          selected={statusFilter}
          onToggle={(v) => setStatusFilter((prev) => toggleSetValue(prev, v))}
        />
        <FilterMultiSelect
          label="Type"
          options={typeOptions}
          selected={typeFilter}
          onToggle={(v) => setTypeFilter((prev) => toggleSetValue(prev, v))}
        />
        <FilterMultiSelect
          label="Priority"
          options={priorityOptions}
          selected={priorityFilter}
          onToggle={(v) => setPriorityFilter((prev) => toggleSetValue(prev, v))}
        />
        <FilterMultiSelect
          label="Label"
          options={labelOptions}
          selected={labelFilter}
          onToggle={(v) => setLabelFilter((prev) => toggleSetValue(prev, v))}
        />
        <FilterMultiSelect
          label="Milestone"
          options={milestoneOptions}
          selected={milestoneFilter}
          onToggle={(v) => setMilestoneFilter((prev) => toggleSetValue(prev, v))}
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
