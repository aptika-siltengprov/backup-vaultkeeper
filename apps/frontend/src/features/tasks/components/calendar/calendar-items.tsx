import { cn } from '@/lib/utils'
import { useDraggable } from '@dnd-kit/core'
import { RiFlagLine } from '@remixicon/react'
import { Link } from '@tanstack/react-router'
import type { CalendarMilestoneRecord, TaskPriority, TaskWithProjectRecord } from '../../types'

const PRIORITY_DOT: Record<TaskPriority, string> = {
  high: 'bg-destructive',
  medium: 'bg-amber-500',
  low: 'bg-sky-500',
  none: 'bg-muted-foreground/40',
}

interface CalendarMilestoneBannerProps {
  milestone: CalendarMilestoneRecord
}

export function CalendarMilestoneBanner({ milestone }: CalendarMilestoneBannerProps) {
  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: String(milestone.projectId) }}
      search={{ tab: 'milestones' }}
      className={cn(
        'flex items-center gap-1 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/20',
        milestone.state === 'closed' && 'opacity-60',
      )}
      title={`${milestone.project.emoji} ${milestone.project.name}: ${milestone.name}`}
    >
      <RiFlagLine className="size-3 shrink-0" />
      <span aria-hidden="true">{milestone.project.emoji}</span>
      <span className="truncate">{milestone.name}</span>
    </Link>
  )
}

interface CalendarTaskPillProps {
  task: TaskWithProjectRecord
  onSelect: (task: TaskWithProjectRecord) => void
  draggable?: boolean
}

export function CalendarTaskPill({ task, onSelect, draggable = true }: CalendarTaskPillProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `task-${task.id}`,
    data: { task },
    disabled: !draggable,
  })

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined

  const isDone = task.status === 'done'

  return (
    <button
      ref={setNodeRef}
      type="button"
      style={style}
      {...(draggable ? listeners : {})}
      {...(draggable ? attributes : {})}
      onClick={() => onSelect(task)}
      className={cn(
        'flex w-full items-center gap-1.5 rounded border bg-card px-1.5 py-0.5 text-left text-[11px] shadow-2xs transition-colors hover:bg-accent',
        isDone && 'opacity-60 line-through',
        isDragging && 'z-50 opacity-50',
      )}
      title={`${task.taskKey} ${task.title}`}
    >
      <span
        className={cn('size-1.5 shrink-0 rounded-full', PRIORITY_DOT[task.priority])}
        aria-hidden="true"
      />
      <span aria-hidden="true" className="shrink-0">
        {task.project.emoji}
      </span>
      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{task.taskKey}</span>
      <span className="truncate font-medium">{task.title}</span>
    </button>
  )
}
