import { describe, it, expect, afterEach } from 'vitest'
import { cronMatches, validate } from './scheduler-cron.js'
import { getNextCronRun } from './modules/backup/jobs/backup-summary.domain.js'

describe('cronMatches', () => {
  it('matches * * * * * for any minute', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 14, 30))
    expect(cronMatches('* * * * *', date)).toBe(true)
  })

  it('matches specific minute', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 14, 30))
    expect(cronMatches('30 * * * *', date)).toBe(true)
  })

  it('does not match non-matching minute', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 14, 31))
    expect(cronMatches('30 * * * *', date)).toBe(false)
  })

  it('matches specific hour and minute in UTC', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 2, 0))
    expect(cronMatches('0 2 * * *', date)).toBe(true)
  })

  it('does not match non-matching hour in UTC', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 3, 0))
    expect(cronMatches('0 2 * * *', date)).toBe(false)
  })

  it('matches day of week in UTC', () => {
    // 2026-06-24 is Wednesday (3)
    const date = new Date(Date.UTC(2026, 5, 24, 2, 0))
    expect(cronMatches('0 2 * * 3', date)).toBe(true)
  })

  it('does not match non-matching day of week in UTC', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 2, 0))
    expect(cronMatches('0 2 * * 0', date)).toBe(false)
  })

  it('matches */5 step values', () => {
    const date = new Date(2026, 5, 24, 14, 5)
    expect(cronMatches('*/5 * * * *', date)).toBe(true)
  })

  it('does not match non-multiple for */5', () => {
    const date = new Date(2026, 5, 24, 14, 3)
    expect(cronMatches('*/5 * * * *', date)).toBe(false)
  })

  it('matches range values', () => {
    const date = new Date(2026, 5, 24, 14, 15)
    expect(cronMatches('10-20 * * * *', date)).toBe(true)
  })

  it('matches list values', () => {
    const date = new Date(2026, 5, 24, 14, 5)
    expect(cronMatches('5,15,25 * * * *', date)).toBe(true)
  })

  it('matches exact day of month', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 2, 0))
    expect(cronMatches('0 2 24 * *', date)).toBe(true)
  })

  it('does not match non-matching day of month', () => {
    const date = new Date(Date.UTC(2026, 5, 25, 2, 0))
    expect(cronMatches('0 2 24 * *', date)).toBe(false)
  })

  it('matches exact month', () => {
    const date = new Date(Date.UTC(2026, 5, 24, 2, 0))
    expect(cronMatches('0 2 * 6 *', date)).toBe(true)
  })

  it('does not match non-matching month', () => {
    const date = new Date(Date.UTC(2026, 6, 24, 2, 0))
    expect(cronMatches('0 2 * 6 *', date)).toBe(false)
  })
})

describe('validate', () => {
  it('returns true for valid 5-field cron expression', () => {
    expect(validate('0 2 * * *')).toBe(true)
  })

  it('returns true for valid cron with step values', () => {
    expect(validate('*/5 * * * *')).toBe(true)
  })

  it('returns true for valid cron with range values', () => {
    expect(validate('10-20 * * * *')).toBe(true)
  })

  it('returns true for valid cron with list values', () => {
    expect(validate('5,15,25 * * * *')).toBe(true)
  })

  it('returns false for invalid cron expression', () => {
    expect(validate('invalid-cron')).toBe(false)
  })

  it('returns false for random string', () => {
    expect(validate('abc def ghi')).toBe(false)
  })

  it('returns false for empty string', () => {
    expect(validate('')).toBe(false)
  })

  it('returns false for too few fields', () => {
    expect(validate('* * *')).toBe(false)
  })

  it('returns false for 6-field cron expressions', () => {
    expect(validate('0 0 2 * * *')).toBe(false)
  })

  it('supports day-of-week 7 and named days in both cronMatches and getNextCronRun', () => {
    expect(validate('0 2 * * 7')).toBe(true)
    expect(validate('0 2 * * SUN')).toBe(true)

    // 2026-11-22 is Sunday; 2026-11-23 is Monday
    expect(cronMatches('0 2 * * 7', new Date('2026-11-22T02:00:00.000Z'))).toBe(true)
    expect(cronMatches('0 2 * * 7', new Date('2026-11-23T02:00:00.000Z'))).toBe(false)

    const nextSun = getNextCronRun('0 2 * * SUN', new Date('2026-11-23T00:00:00.000Z'))
    expect(nextSun).toBe('2026-11-29T02:00:00.000Z')
  })
})

describe('UTC consistency under non-UTC process TZ', () => {
  const originalTz = process.env.TZ

  afterEach(() => {
    if (originalTz === undefined) {
      delete process.env.TZ
    } else {
      process.env.TZ = originalTz
    }
  })

  it('matches UTC time and agrees with getNextCronRun under TZ=America/New_York', () => {
    process.env.TZ = 'America/New_York'
    const expr = '0 2 * * *'

    expect(cronMatches(expr, new Date('2026-11-19T02:00:00.000Z'))).toBe(true)
    expect(cronMatches(expr, new Date('2026-11-19T07:00:00.000Z'))).toBe(false)

    const nextRun = getNextCronRun(expr)
    expect(nextRun).not.toBeNull()
    expect(cronMatches(expr, new Date(nextRun!))).toBe(true)
  })
})
