import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { EmptyState } from '@/components/shared/placeholder-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  formatTaskDueDate,
  isTaskOverdue,
  TASK_LABEL_COLOR_CLASSES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_TYPE_LABELS,
} from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import { updateTask } from '@/services/update-task'
import type { TaskPriority, TaskRecord, TaskStatus, TaskType } from '@/types'
import { RiBookmarkLine, RiBugLine, RiFilter3Line, RiToolsLine } from '@remixicon/react'
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import * as React from 'react'

const STATUS_ORDER: Record<TaskStatus, number> = {
  backlog: 0,
  todo: 1,
  in_progress: 2,
  testing: 3,
  done: 4,
}

const PRIORITY_ORDER: Record<TaskPriority, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
}

function TypeBadge({ type }: { type: TaskType }) {
  const label = TASK_TYPE_LABELS[type]
  const icon =
    type === 'bug' ? (
      <RiBugLine className="size-3.5 shrink-0 text-red-500" aria-hidden="true" />
    ) : type === 'chore' ? (
      <RiToolsLine className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
    ) : (
      <RiBookmarkLine className="size-3.5 shrink-0 text-blue-500" aria-hidden="true" />
    )

  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      {icon}
      <span>{label}</span>
    </span>
  )
}

interface ProjectTableProps {
  tasks: TaskRecord[]
  isArchived: boolean
  onSelectTask: (task: TaskRecord) => void
}

interface FilterOption {
  value: string
  label: string
}

function FilterMultiSelect({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string
  options: FilterOption[]
  selected: Set<string>
  onToggle: (value: string) => void
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={selected.size > 0 ? 'secondary' : 'outline'}
          size="sm"
          className="h-8 gap-1.5 rounded-none text-xs"
        >
          <span>{label}</span>
          {selected.size > 0 && (
            <Badge variant="outline" className="rounded-none px-1 py-0 text-[10px]">
              {selected.size}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-52 rounded-none p-2">
        <div className="max-h-60 space-y-1 overflow-y-auto">
          {options.map((opt) => (
            <label
              key={opt.value}
              className="flex cursor-pointer items-center gap-2 px-1.5 py-1 text-xs hover:bg-muted/60"
            >
              <input
                type="checkbox"
                checked={selected.has(opt.value)}
                onChange={() => onToggle(opt.value)}
                className="size-3.5 accent-primary"
              />
              <span className="truncate">{opt.label}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function toggleSetValue<T extends string>(prev: Set<T>, value: T): Set<T> {
  const next = new Set(prev)
  if (next.has(value)) {
    next.delete(value)
  } else {
    next.add(value)
  }
  return next
}
export function ProjectTable({ tasks, isArchived, onSelectTask }: ProjectTableProps) {
  const router = useRouter()
  const [sorting, setSorting] = React.useState<SortingState>([{ id: 'taskNumber', desc: true }])
  const [statusFilter, setStatusFilter] = React.useState<Set<string>>(() => new Set())
  const [typeFilter, setTypeFilter] = React.useState<Set<string>>(() => new Set())
  const [priorityFilter, setPriorityFilter] = React.useState<Set<string>>(() => new Set())
  const [labelFilter, setLabelFilter] = React.useState<Set<string>>(() => new Set())
  const [milestoneFilter, setMilestoneFilter] = React.useState<Set<string>>(() => new Set())

  const labelOptions = React.useMemo<FilterOption[]>(() => {
    const seen = new Map<number, string>()
    for (const task of tasks) {
      for (const l of task.labels) {
        if (!seen.has(l.id)) seen.set(l.id, l.name)
      }
    }
    const sorted = Array.from(seen.entries())
      .sort((a, b) => a[1].localeCompare(b[1], undefined, { sensitivity: 'base' }))
      .map(([id, name]) => ({ value: String(id), label: name }))
    return [{ value: 'unlabeled', label: 'Unlabeled' }, ...sorted]
  }, [tasks])

  const milestoneOptions = React.useMemo<FilterOption[]>(() => {
    const seen = new Map<number, string>()
    for (const task of tasks) {
      if (task.milestone && !seen.has(task.milestone.id)) {
        seen.set(task.milestone.id, task.milestone.name)
      }
    }
    const sorted = Array.from(seen.entries())
      .sort((a, b) => a[1].localeCompare(b[1], undefined, { sensitivity: 'base' }))
      .map(([id, name]) => ({ value: String(id), label: name }))
    return [{ value: 'none', label: 'No milestone' }, ...sorted]
  }, [tasks])

  const statusOptions = React.useMemo<FilterOption[]>(
    () => TASK_STATUSES.map((s) => ({ value: s.value, label: s.label })),
    [],
  )

  const typeOptions = React.useMemo<FilterOption[]>(
    () =>
      (['feature', 'bug', 'chore'] as TaskType[]).map((t) => ({
        value: t,
        label: TASK_TYPE_LABELS[t],
      })),
    [],
  )

  const priorityOptions = React.useMemo<FilterOption[]>(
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

  const filteredTasks = React.useMemo(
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

  const handleInlineUpdate = React.useCallback(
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

  const columns = React.useMemo<ColumnDef<TaskRecord>[]>(
    () => [
      {
        id: 'taskNumber',
        accessorKey: 'taskNumber',
        header: ({ column }) => <DataTableColumnHeader column={column} title="ID" />,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">{row.original.taskKey}</span>
        ),
      },
      {
        id: 'title',
        accessorKey: 'title',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Title" />,
        sortingFn: (rowA, rowB) =>
          rowA.original.title.localeCompare(rowB.original.title, undefined, {
            sensitivity: 'base',
          }),
        cell: ({ row }) => (
          <span className="font-medium text-foreground">{row.original.title}</span>
        ),
      },
      {
        id: 'type',
        accessorKey: 'type',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Type" />,
        sortingFn: (rowA, rowB) =>
          TASK_TYPE_LABELS[rowA.original.type].localeCompare(TASK_TYPE_LABELS[rowB.original.type]),
        cell: ({ row }) => <TypeBadge type={row.original.type} />,
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        sortingFn: (rowA, rowB) =>
          STATUS_ORDER[rowA.original.status] - STATUS_ORDER[rowB.original.status],
        cell: ({ row }) => (
          <select
            aria-label={`Status for ${row.original.taskKey}`}
            value={row.original.status}
            disabled={isArchived}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              void handleInlineUpdate(row.original.id, {
                status: e.target.value as TaskStatus,
              })
            }
            className="h-7 rounded-none border border-transparent bg-transparent px-1.5 text-xs hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          >
            {TASK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        ),
      },
      {
        id: 'priority',
        accessorKey: 'priority',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Priority" />,
        sortingFn: (rowA, rowB) =>
          PRIORITY_ORDER[rowA.original.priority] - PRIORITY_ORDER[rowB.original.priority],
        cell: ({ row }) => (
          <select
            aria-label={`Priority for ${row.original.taskKey}`}
            value={row.original.priority}
            disabled={isArchived}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              void handleInlineUpdate(row.original.id, {
                priority: e.target.value as TaskPriority,
              })
            }
            className="h-7 rounded-none border border-transparent bg-transparent px-1.5 text-xs hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
          >
            {(['none', 'low', 'medium', 'high'] as TaskPriority[]).map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        ),
      },
      {
        id: 'dueDate',
        accessorFn: (row) => row.dueDate ?? undefined,
        sortUndefined: 'last',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Due date" />,
        cell: ({ row }) => {
          const { dueDate, status } = row.original
          if (!dueDate) {
            return <span className="text-xs text-muted-foreground">—</span>
          }
          const overdue = isTaskOverdue(dueDate, status)
          return (
            <span
              className={cn(
                'text-xs whitespace-nowrap',
                overdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground',
              )}
            >
              {formatTaskDueDate(dueDate)}
            </span>
          )
        },
      },
      {
        id: 'milestone',
        accessorFn: (row) => row.milestone?.name ?? undefined,
        sortUndefined: 'last',
        sortingFn: (rowA, rowB) => {
          const a = rowA.original.milestone?.name ?? ''
          const b = rowB.original.milestone?.name ?? ''
          return a.localeCompare(b, undefined, { sensitivity: 'base' })
        },
        header: ({ column }) => <DataTableColumnHeader column={column} title="Milestone" />,
        cell: ({ row }) => {
          const milestone = row.original.milestone
          if (!milestone) {
            return <span className="text-xs text-muted-foreground">—</span>
          }
          return (
            <Badge
              variant="outline"
              className={cn(
                'rounded-none text-[11px] font-normal',
                milestone.state === 'closed' && 'text-muted-foreground',
              )}
            >
              {milestone.name}
            </Badge>
          )
        },
      },
      {
        id: 'labels',
        accessorFn: (row) =>
          row.labels.length > 0
            ? row.labels
                .map((l) => l.name)
                .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
                .join(', ')
            : undefined,
        sortUndefined: 'last',
        sortingFn: (rowA, rowB) => {
          const a = rowA.getValue<string | undefined>('labels') ?? ''
          const b = rowB.getValue<string | undefined>('labels') ?? ''
          return a.localeCompare(b, undefined, { sensitivity: 'base' })
        },
        header: ({ column }) => <DataTableColumnHeader column={column} title="Labels" />,
        cell: ({ row }) => {
          const labels = row.original.labels
          if (labels.length === 0) {
            return <span className="text-xs text-muted-foreground">—</span>
          }
          return (
            <div className="flex flex-wrap gap-1">
              {labels.map((label) => (
                <Badge
                  key={label.id}
                  variant="outline"
                  className={cn(
                    'rounded-none px-1.5 py-0 text-[10px] font-medium',
                    TASK_LABEL_COLOR_CLASSES[label.color],
                  )}
                >
                  {label.name}
                </Badge>
              ))}
            </div>
          )
        },
      },
    ],
    [handleInlineUpdate, isArchived],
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
            className="h-8 rounded-none text-xs text-muted-foreground"
          >
            Clear filters
          </Button>
        )}
      </div>

      <div className="overflow-x-auto border bg-card">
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
