import type { TaskPriority } from '@/types'
import { TASK_PRIORITY_LABELS } from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import { RiArrowDownLine, RiArrowUpDoubleLine, RiEqualLine, RiSubtractLine } from '@remixicon/react'
import * as React from 'react'

const PRIORITY_INDICATOR_CONFIG: Record<
  TaskPriority,
  { className: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  high: { className: 'font-medium text-red-600 dark:text-red-400', Icon: RiArrowUpDoubleLine },
  medium: { className: 'font-medium text-amber-600 dark:text-amber-400', Icon: RiEqualLine },
  low: { className: 'font-medium text-blue-600 dark:text-blue-400', Icon: RiArrowDownLine },
  none: { className: 'text-muted-foreground/60', Icon: RiSubtractLine },
}

export interface TaskPriorityIndicatorProps {
  priority: TaskPriority
  showLabel?: boolean
  className?: string
  iconClassName?: string
}

export function TaskPriorityIndicator({
  priority,
  showLabel = false,
  className,
  iconClassName = 'size-3.5',
}: TaskPriorityIndicatorProps) {
  const label = `Priority: ${TASK_PRIORITY_LABELS[priority]}`
  const { className: configClass, Icon } = PRIORITY_INDICATOR_CONFIG[priority]

  return (
    <span
      className={cn(
        'inline-flex items-center',
        showLabel ? 'gap-1 text-xs' : 'gap-0.5 text-[11px]',
        configClass,
        className,
      )}
      aria-label={label}
      title={label}
    >
      <Icon className={cn('shrink-0', iconClassName)} aria-hidden="true" />
      {showLabel ? (
        <span className="hidden sm:inline">{TASK_PRIORITY_LABELS[priority]}</span>
      ) : null}
    </span>
  )
}
