import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import {
  formatTaskDueDate,
  isTaskOverdue,
  TASK_LABEL_COLOR_CLASSES,
  TASK_TYPE_LABELS,
} from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import type { TaskPriority, TaskRecord, TaskStatus, TaskType } from '../../types/task'
import { RiBookmarkLine, RiBugLine, RiToolsLine } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'
import type { FilterOption } from './project-table-filters'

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

function InlineSelectCell<T extends string>({
  ariaLabel,
  value,
  disabled,
  options,
  onChange,
}: {
  ariaLabel: string
  value: T
  disabled: boolean
  options: FilterOption<T>[]
  onChange: (value: T) => void
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value as T)}
      className="h-7 rounded-none border border-transparent bg-transparent px-1.5 text-xs hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  )
}

export function getProjectTableColumns({
  isArchived,
  statusOptions,
  priorityOptions,
  onInlineUpdate,
}: {
  isArchived: boolean
  statusOptions: FilterOption<TaskStatus>[]
  priorityOptions: FilterOption<TaskPriority>[]
  onInlineUpdate: (taskId: number, patch: { status?: TaskStatus; priority?: TaskPriority }) => void
}): ColumnDef<TaskRecord>[] {
  return [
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
      cell: ({ row }) => <span className="font-medium text-foreground">{row.original.title}</span>,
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
        <InlineSelectCell
          ariaLabel={`Status for ${row.original.taskKey}`}
          value={row.original.status}
          disabled={isArchived}
          options={statusOptions}
          onChange={(status) => onInlineUpdate(row.original.id, { status })}
        />
      ),
    },
    {
      id: 'priority',
      accessorKey: 'priority',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Priority" />,
      sortingFn: (rowA, rowB) =>
        PRIORITY_ORDER[rowA.original.priority] - PRIORITY_ORDER[rowB.original.priority],
      cell: ({ row }) => (
        <InlineSelectCell
          ariaLabel={`Priority for ${row.original.taskKey}`}
          value={row.original.priority}
          disabled={isArchived}
          options={priorityOptions}
          onChange={(priority) => onInlineUpdate(row.original.id, { priority })}
        />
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
  ]
}
