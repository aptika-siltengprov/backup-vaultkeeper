import {
  formatTaskDueDate,
  isTaskOverdue,
  TASK_LABEL_COLOR_CLASSES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_TYPE_LABELS,
} from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import type { TaskPriority, TaskRecord, TaskStatus, TaskType } from '@/types'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  RiArrowDownLine,
  RiArrowUpDoubleLine,
  RiBookmarkLine,
  RiBugLine,
  RiCalendarLine,
  RiCheckboxMultipleLine,
  RiDraggable,
  RiEqualLine,
  RiSubtractLine,
  RiToolsLine,
} from '@remixicon/react'

interface TaskBoardCardProps {
  task: TaskRecord
  isArchived?: boolean
  isOverlay?: boolean
  onClick?: (task: TaskRecord) => void
  onStatusChange?: (task: TaskRecord, status: TaskStatus) => void
}

function TaskTypeIcon({ type }: { type: TaskType }) {
  const label = `Type: ${TASK_TYPE_LABELS[type]}`
  switch (type) {
    case 'bug':
      return <RiBugLine className="size-3.5 shrink-0 text-red-500" aria-label={label} />
    case 'chore':
      return <RiToolsLine className="size-3.5 shrink-0 text-muted-foreground" aria-label={label} />
    case 'feature':
      return <RiBookmarkLine className="size-3.5 shrink-0 text-blue-500" aria-label={label} />
  }
}

function TaskPriorityIndicator({ priority }: { priority: TaskPriority }) {
  const label = `Priority: ${TASK_PRIORITY_LABELS[priority]}`
  switch (priority) {
    case 'high':
      return (
        <span
          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-red-600 dark:text-red-400"
          aria-label={label}
          title={label}
        >
          <RiArrowUpDoubleLine className="size-3.5" aria-hidden="true" />
        </span>
      )
    case 'medium':
      return (
        <span
          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400"
          aria-label={label}
          title={label}
        >
          <RiEqualLine className="size-3.5" aria-hidden="true" />
        </span>
      )
    case 'low':
      return (
        <span
          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400"
          aria-label={label}
          title={label}
        >
          <RiArrowDownLine className="size-3.5" aria-hidden="true" />
        </span>
      )
    case 'none':
      return (
        <span
          className="inline-flex items-center text-[11px] text-muted-foreground/60"
          aria-label={label}
          title={label}
        >
          <RiSubtractLine className="size-3.5" aria-hidden="true" />
        </span>
      )
  }
}

export function TaskBoardCard({
  task,
  isArchived = false,
  isOverlay = false,
  onClick,
  onStatusChange,
}: TaskBoardCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', task },
    disabled: isArchived || isOverlay,
  })

  const style = isOverlay
    ? undefined
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      }

  const overdue = isTaskOverdue(task.dueDate, task.status)

  return (
    <article
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      data-testid={`task-card-${task.taskKey}`}
      onClick={() => onClick?.(task)}
      className={cn(
        'group cursor-pointer border bg-card p-3 text-left transition-colors hover:border-foreground/25 hover:bg-accent/30',
        isDragging && 'opacity-40',
        isOverlay && 'shadow-md ring-1 ring-ring',
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          {!isArchived && (
            <button
              type="button"
              aria-label={`Drag ${task.taskKey}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex cursor-grab items-center text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
              {...attributes}
              {...listeners}
            >
              <RiDraggable className="size-3.5" aria-hidden="true" />
            </button>
          )}
          <TaskTypeIcon type={task.type} />
          <span className="font-mono font-medium">{task.taskKey}</span>
        </div>
        <TaskPriorityIndicator priority={task.priority} />
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClick?.(task)
        }}
        className="mt-1.5 block w-full text-left text-sm leading-snug font-medium text-foreground focus-visible:underline focus-visible:outline-none"
      >
        {task.title}
      </button>

      {task.labels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.map((label) => (
            <span
              key={label.id}
              className={cn(
                'inline-flex items-center border px-1.5 py-0.5 text-[11px] leading-none font-medium',
                TASK_LABEL_COLOR_CLASSES[label.color],
              )}
            >
              {label.name}
            </span>
          ))}
        </div>
      )}

      {(task.dueDate || task.subtaskCounts.total > 0) && (
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          {task.dueDate ? (
            <span
              data-testid={`task-due-date-${task.taskKey}`}
              className={cn(
                'inline-flex items-center gap-1',
                overdue && 'font-medium text-red-600 dark:text-red-400',
              )}
            >
              <RiCalendarLine className="size-3.5" aria-hidden="true" />
              {formatTaskDueDate(task.dueDate)}
            </span>
          ) : (
            <span />
          )}

          {task.subtaskCounts.total > 0 && (
            <span className="inline-flex items-center gap-1 font-mono text-[11px]">
              <RiCheckboxMultipleLine className="size-3.5" aria-hidden="true" />
              {task.subtaskCounts.completed}/{task.subtaskCounts.total}
            </span>
          )}
        </div>
      )}

      {!isArchived && !isOverlay && (
        <div className="mt-2 border-t border-border/50 pt-1.5 md:opacity-0 md:transition-opacity md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <select
            aria-label={`Change status for ${task.taskKey}`}
            value={task.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation()
              onStatusChange?.(task, e.target.value as TaskStatus)
            }}
            className="h-6 w-full border border-input bg-background px-1.5 text-[11px] text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
          >
            {TASK_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </article>
  )
}
