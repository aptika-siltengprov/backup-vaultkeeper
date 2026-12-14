import { Button } from '@/components/ui/button'
import { formatTaskDueDate } from '@/lib/task-constants'
import { cn } from '@/lib/utils'
import { RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine } from '@remixicon/react'
import { formatMonthYearLabel, type MonthStripDay, type YearMonth } from '../../lib/month-strip'

interface MonthStripProps {
  month: YearMonth
  days: MonthStripDay[]
  selectedDate: string | null
  onSelectDate: (date: string) => void
  onClearDate: () => void
  onPrevMonth: () => void
  onNextMonth: () => void
  onToday: () => void
}

export function MonthStrip({
  month,
  days,
  selectedDate,
  onSelectDate,
  onClearDate,
  onPrevMonth,
  onNextMonth,
  onToday,
}: MonthStripProps) {
  const monthLabel = formatMonthYearLabel(month)

  return (
    <section
      aria-label="Monthly task due-date strip"
      className="rounded-xl border border-border bg-card p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">{monthLabel}</h2>
          {selectedDate && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClearDate}
              className="h-7 gap-1 px-2 text-xs"
            >
              <RiCloseLine className="size-3.5" aria-hidden="true" />
              Clear date
            </Button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous month"
            onClick={onPrevMonth}
          >
            <RiArrowLeftSLine className="size-4" aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onToday}>
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Next month"
            onClick={onNextMonth}
          >
            <RiArrowRightSLine className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${days.length}, minmax(2.125rem, 1fr))` }}
        >
          {days.map((day) => {
            const isSelected = selectedDate === day.date
            const label = `${formatTaskDueDate(day.date, { includeYear: true })}, ${day.dueCount} ${
              day.dueCount === 1 ? 'task' : 'tasks'
            }`

            return (
              <button
                key={day.date}
                type="button"
                data-testid={`month-strip-day-${day.date}`}
                data-today={day.isToday ? 'true' : undefined}
                data-weekend={day.isWeekend ? 'true' : undefined}
                data-overdue={day.hasOverdue ? 'true' : undefined}
                aria-pressed={isSelected}
                aria-label={label}
                onClick={() => onSelectDate(day.date)}
                className={cn(
                  'flex flex-col items-center justify-between gap-1 rounded-md border px-1 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : cn(
                        'hover:bg-accent/60',
                        day.isWeekend ? 'bg-muted/40' : 'bg-background',
                        day.isToday && 'border-primary/70 bg-primary/10',
                        day.hasOverdue && !day.isToday && 'border-destructive/40',
                      ),
                )}
              >
                <span
                  className={cn(
                    'text-[10px] font-medium uppercase leading-none',
                    isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground',
                  )}
                >
                  {day.weekdayInitial}
                </span>
                <span className="text-xs font-semibold tabular-nums leading-none">
                  {day.dayOfMonth}
                </span>
                <span
                  className={cn(
                    'inline-flex min-w-5 items-center justify-center rounded-full px-1 text-[11px] tabular-nums leading-4',
                    day.dueCount === 0
                      ? isSelected
                        ? 'text-primary-foreground/70'
                        : 'text-muted-foreground/60'
                      : isSelected
                        ? 'bg-primary-foreground/20 font-semibold text-primary-foreground'
                        : day.hasOverdue
                          ? 'bg-destructive/15 font-semibold text-destructive'
                          : 'bg-primary/15 font-semibold text-primary',
                  )}
                >
                  {day.dueCount}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
