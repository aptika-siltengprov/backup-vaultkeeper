import { DataTableColumnHeader } from '@/components/shared/data-table-column-header'
import { Badge } from '@/components/ui/badge'
import {
  formatTaskDueDate,
  isTaskOverdue,
  TASK_LABEL_COLOR_CLASSES,
  TASK_TYPE_LABELS,
} from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import type { TaskPriority, TaskStatus, TaskType, TaskWithProjectRecord } from '../../types/task'
import { RiBookmarkLine, RiBugLine, RiToolsLine } from '@remixicon/react'
import type { ColumnDef } from '@tanstack/react-table'
import type { FilterOption } from '../table/project-table-filters'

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
      <RiBugLine className="size-3.5 shrink-0 text-destructive" aria-hidden="true" />
    ) : type === 'chore' ? (
      <RiToolsLine className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
    ) : (
      <RiBookmarkLine className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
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
  options,
  onChange,
}: {
  ariaLabel: string
  value: T
  options: FilterOption<T>[]
  onChange: (value: T) => void
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value as T)}
      className="h-7 rounded-md border border-transparent bg-transparent px-1.5 text-xs hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  )
}

export function getAllTasksColumns({
  statusOptions,
  priorityOptions,
  onInlineUpdate,
}: {
  statusOptions: FilterOption<TaskStatus>[]
  priorityOptions: FilterOption<TaskPriority>[]
  onInlineUpdate: (taskId: number, patch: { status?: TaskStatus; priority?: TaskPriority }) => void
}): ColumnDef<TaskWithProjectRecord>[] {
  return [
    {
      id: 'taskKey',
      accessorKey: 'taskKey',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Key" />,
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
      id: 'project',
      accessorFn: (row) => row.project.name,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Project" />,
      sortingFn: (rowA, rowB) =>
        rowA.original.project.name.localeCompare(rowB.original.project.name, undefined, {
          sensitivity: 'base',
        }),
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
          <span aria-hidden="true">{row.original.project.emoji}</span>
          <span>{row.original.project.name}</span>
        </span>
      ),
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
          options={priorityOptions}
          onChange={(priority) => onInlineUpdate(row.original.id, { priority })}
        />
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
      id: 'labels',
      accessorFn: (row) =>
        row.labels.length > 0
          ? row.labels
              .map((l) => l.name)
              .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
              .join(', ')
          : undefined,
      sortUndefined: 'last',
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
                  'px-1.5 py-0 text-[10px] font-medium',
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
              overdue ? 'font-medium text-destructive' : 'text-muted-foreground',
            )}
          >
            {formatTaskDueDate(dueDate)}
          </span>
        )
      },
    },
    {
      id: 'subtasks',
      accessorFn: (row) => (row.subtaskCounts.total > 0 ? row.subtaskCounts.completed : undefined),
      sortUndefined: 'last',
      header: ({ column }) => <DataTableColumnHeader column={column} title="Subtasks" />,
      cell: ({ row }) => {
        const { completed, total } = row.original.subtaskCounts
        if (total === 0) {
          return <span className="text-xs text-muted-foreground">—</span>
        }
        return (
          <span className="text-xs tabular-nums text-muted-foreground">
            {completed}/{total}
          </span>
        )
      },
    },
  ]
}
