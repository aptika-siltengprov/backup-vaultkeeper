import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { useDroppable } from '@dnd-kit/core'
import { RiAddLine } from '@remixicon/react'
import type { CalendarDay, CalendarViewMode } from '../../lib/calendar-grid'
import type { CalendarMilestoneRecord, TaskWithProjectRecord } from '../../types'
import { CalendarMilestoneBanner, CalendarTaskPill } from './calendar-items'

const MONTH_MAX_VISIBLE_ITEMS = 3

interface CalendarDayCellProps {
  day: CalendarDay
  isToday: boolean
  viewMode: CalendarViewMode
  tasks: TaskWithProjectRecord[]
  milestones: CalendarMilestoneRecord[]
  onSelectTask: (task: TaskWithProjectRecord) => void
  onQuickCreate: (date: string) => void
}

export function CalendarDayCell({
  day,
  isToday,
  viewMode,
  tasks,
  milestones,
  onSelectTask,
  onQuickCreate,
}: CalendarDayCellProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `day-${day.date}`,
    data: { date: day.date },
  })

  const totalCount = milestones.length + tasks.length
  const shouldCap = viewMode === 'month' && totalCount > MONTH_MAX_VISIBLE_ITEMS

  const visibleMilestones = shouldCap ? milestones.slice(0, MONTH_MAX_VISIBLE_ITEMS) : milestones
  const remainingSlots = shouldCap
    ? Math.max(0, MONTH_MAX_VISIBLE_ITEMS - visibleMilestones.length)
    : tasks.length
  const visibleTasks = shouldCap ? tasks.slice(0, remainingSlots) : tasks
  const overflowCount = shouldCap
    ? totalCount - (visibleMilestones.length + visibleTasks.length)
    : 0

  return (
    <div
      ref={setNodeRef}
      data-testid={`calendar-day-${day.date}`}
      data-today={isToday ? 'true' : 'false'}
      className={cn(
        'group flex flex-col gap-1 border-r border-b p-1.5 transition-colors last:border-r-0',
        viewMode === 'month' ? 'min-h-[116px]' : 'min-h-[360px]',
        !day.isCurrentMonth && viewMode === 'month' && 'bg-muted/25 text-muted-foreground',
        isToday && 'bg-primary/5 ring-1 ring-inset ring-primary/40',
        isOver && 'bg-accent/60 ring-2 ring-inset ring-primary',
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span
          className={cn(
            'inline-flex size-6 items-center justify-center rounded-full text-xs font-medium',
            isToday && 'bg-primary text-primary-foreground',
          )}
        >
          {day.dayOfMonth}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Add task on ${day.date}`}
          className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => onQuickCreate(day.date)}
        >
          <RiAddLine className="size-3.5" />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-1 overflow-hidden">
        {visibleMilestones.map((m) => (
          <CalendarMilestoneBanner key={`m-${m.id}`} milestone={m} />
        ))}
        {visibleTasks.map((t) => (
          <CalendarTaskPill key={`t-${t.id}`} task={t} onSelect={onSelectTask} />
        ))}

        {overflowCount > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="w-full rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                +{overflowCount} more
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-72 space-y-1.5 p-2.5" align="start">
              <p className="text-xs font-semibold text-muted-foreground">{day.date}</p>
              <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {milestones.map((m) => (
                  <CalendarMilestoneBanner key={`pop-m-${m.id}`} milestone={m} />
                ))}
                {tasks.map((t) => (
                  <CalendarTaskPill
                    key={`pop-t-${t.id}`}
                    task={t}
                    onSelect={onSelectTask}
                    draggable={false}
                  />
                ))}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  )
}
