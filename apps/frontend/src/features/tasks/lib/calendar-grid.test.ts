import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  formatCalendarDate,
  getMondayOfWeek,
  getMonthGridDays,
  getVisibleRange,
  getWeekGridDays,
} from './calendar-grid'

describe('calendar-grid', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(formatCalendarDate(new Date(2026, 10, 5))).toBe('2026-11-05')
    expect(formatCalendarDate(new Date(2024, 1, 29))).toBe('2024-02-29')
  })

  it('computes Monday of the week for any weekday including Sunday', () => {
    // 2026-11-15 is a Sunday -> Monday is 2026-11-09
    expect(formatCalendarDate(getMondayOfWeek(new Date(2026, 10, 15)))).toBe('2026-11-09')
    // 2026-11-16 is a Monday -> Monday is 2026-11-16
    expect(formatCalendarDate(getMondayOfWeek(new Date(2026, 10, 16)))).toBe('2026-11-16')
  })

  it('builds a Monday-first month grid with leading and trailing days', () => {
    // Nov 2026 starts on Sunday (Nov 1), ends on Monday (Nov 30)
    // Grid should start Mon Oct 26 and end Sun Dec 6 (42 days = 6 weeks)
    const days = getMonthGridDays(new Date(2026, 10, 16))
    expect(days).toHaveLength(42)
    expect(days[0]).toEqual({ date: '2026-10-26', dayOfMonth: 26, isCurrentMonth: false })
    expect(days[6]).toEqual({ date: '2026-11-01', dayOfMonth: 1, isCurrentMonth: true })
    expect(days[35]).toEqual({ date: '2026-11-30', dayOfMonth: 30, isCurrentMonth: true })
    expect(days[41]).toEqual({ date: '2026-12-06', dayOfMonth: 6, isCurrentMonth: false })
  })

  it('handles leap year February and exact 4-week February', () => {
    // Feb 2024 is a leap year (29 days), starts Thu Feb 1 -> Mon Jan 29 to Sun Mar 3 (35 days)
    const leapDays = getMonthGridDays(new Date(2024, 1, 10))
    expect(leapDays).toHaveLength(35)
    expect(leapDays.some((d) => d.date === '2024-02-29' && d.isCurrentMonth)).toBe(true)

    // Feb 2021 had 28 days starting Mon Feb 1 and ending Sun Feb 28 (28 days = 4 weeks)
    const exactDays = getMonthGridDays(new Date(2021, 1, 15))
    expect(exactDays).toHaveLength(28)
    expect(exactDays[0].date).toBe('2021-02-01')
    expect(exactDays[27].date).toBe('2021-02-28')
  })

  it('builds a 7-day Monday-Sunday week slice', () => {
    const week = getWeekGridDays(new Date(2026, 10, 18)) // Wednesday
    expect(week).toHaveLength(7)
    expect(week[0].date).toBe('2026-11-16')
    expect(week[6].date).toBe('2026-11-22')
  })

  it('returns visible range and formatted label for month and week modes', () => {
    const monthRange = getVisibleRange('month', new Date(2026, 10, 16))
    expect(monthRange.from).toBe('2026-10-26')
    expect(monthRange.to).toBe('2026-12-06')
    expect(monthRange.label).toBe('November 2026')

    const weekRange = getVisibleRange('week', new Date(2026, 10, 16))
    expect(weekRange.from).toBe('2026-11-16')
    expect(weekRange.to).toBe('2026-11-22')
    expect(weekRange.label).toContain('Nov 16')
    expect(weekRange.label).toContain('2026')
  })

  it('shifts days and months cleanly', () => {
    expect(formatCalendarDate(addDays(new Date(2026, 10, 30), 1))).toBe('2026-12-01')
    expect(formatCalendarDate(addMonths(new Date(2026, 11, 15), 1))).toBe('2027-01-01')
  })
})
