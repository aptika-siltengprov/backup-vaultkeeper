export type CalendarViewMode = 'month' | 'week'

export interface CalendarDay {
  date: string
  dayOfMonth: number
  isCurrentMonth: boolean
}

export interface CalendarRange {
  days: CalendarDay[]
  from: string
  to: string
  label: string
}

export function formatCalendarDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function addMonths(date: Date, months: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + months, 1)
}

export function getMondayOfWeek(date: Date): Date {
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + diff)
}

export function getMonthGridDays(anchorDate: Date): CalendarDay[] {
  const year = anchorDate.getFullYear()
  const month = anchorDate.getMonth()
  const firstOfMonth = new Date(year, month, 1)
  const lastOfMonth = new Date(year, month + 1, 0)

  const gridStart = getMondayOfWeek(firstOfMonth)
  const lastMonday = getMondayOfWeek(lastOfMonth)
  const gridEnd = addDays(lastMonday, 6)

  const days: CalendarDay[] = []
  let cursor = gridStart
  while (cursor <= gridEnd) {
    days.push({
      date: formatCalendarDate(cursor),
      dayOfMonth: cursor.getDate(),
      isCurrentMonth: cursor.getMonth() === month && cursor.getFullYear() === year,
    })
    cursor = addDays(cursor, 1)
  }

  return days
}

export function getWeekGridDays(anchorDate: Date): CalendarDay[] {
  const monday = getMondayOfWeek(anchorDate)
  const anchorMonth = anchorDate.getMonth()
  const anchorYear = anchorDate.getFullYear()

  return Array.from({ length: 7 }, (_, index) => {
    const current = addDays(monday, index)
    return {
      date: formatCalendarDate(current),
      dayOfMonth: current.getDate(),
      isCurrentMonth: current.getMonth() === anchorMonth && current.getFullYear() === anchorYear,
    }
  })
}

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' })
const shortDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
})
const shortDateWithYearFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export function getVisibleRange(viewMode: CalendarViewMode, anchorDate: Date): CalendarRange {
  if (viewMode === 'month') {
    const days = getMonthGridDays(anchorDate)
    return {
      days,
      from: days[0].date,
      to: days[days.length - 1].date,
      label: monthFormatter.format(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1)),
    }
  }

  const days = getWeekGridDays(anchorDate)
  const monday = getMondayOfWeek(anchorDate)
  const sunday = addDays(monday, 6)
  const label = `${shortDateFormatter.format(monday)} – ${shortDateWithYearFormatter.format(sunday)}`

  return {
    days,
    from: days[0].date,
    to: days[6].date,
    label,
  }
}
