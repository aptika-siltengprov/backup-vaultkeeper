import type { TaskWithProjectRecord } from '../types/task'
import { formatCalendarDate } from './calendar-grid'

export interface YearMonth {
  year: number
  monthIndex: number
}

export interface MonthStripDay {
  date: string
  dayOfMonth: number
  weekdayInitial: string
  isToday: boolean
  isWeekend: boolean
  dueCount: number
  hasOverdue: boolean
}

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const

const monthYearFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
})

export function formatMonthYearLabel({ year, monthIndex }: YearMonth): string {
  return monthYearFormatter.format(new Date(year, monthIndex, 1))
}

export function getMonthStripDays(
  { year, monthIndex }: YearMonth,
  todayStr: string,
  tasks: ReadonlyArray<Pick<TaskWithProjectRecord, 'dueDate' | 'status'>>,
): MonthStripDay[] {
  const countsByDate = new Map<string, { dueCount: number; hasOverdue: boolean }>()

  for (const task of tasks) {
    if (!task.dueDate) continue
    const entry = countsByDate.get(task.dueDate) ?? { dueCount: 0, hasOverdue: false }
    entry.dueCount += 1
    if (task.dueDate < todayStr && task.status !== 'done') {
      entry.hasOverdue = true
    }
    countsByDate.set(task.dueDate, entry)
  }

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const days: MonthStripDay[] = []

  for (let day = 1; day <= daysInMonth; day += 1) {
    const current = new Date(year, monthIndex, day)
    const dateStr = formatCalendarDate(current)
    const dayOfWeek = current.getDay()
    const stats = countsByDate.get(dateStr)

    days.push({
      date: dateStr,
      dayOfMonth: day,
      weekdayInitial: WEEKDAY_INITIALS[dayOfWeek],
      isToday: dateStr === todayStr,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      dueCount: stats?.dueCount ?? 0,
      hasOverdue: stats?.hasOverdue ?? false,
    })
  }

  return days
}
