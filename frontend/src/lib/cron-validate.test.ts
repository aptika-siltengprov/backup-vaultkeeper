import { describe, it, expect } from 'vitest'
import { validateCron } from './cron-validate'

describe('validateCron', () => {
  it('returns true for valid 5-field cron expression', () => {
    expect(validateCron('0 2 * * *')).toBe(true)
  })

  it('returns true for valid cron with step values', () => {
    expect(validateCron('*/5 * * * *')).toBe(true)
  })

  it('returns true for valid cron with range values', () => {
    expect(validateCron('10-20 * * * *')).toBe(true)
  })

  it('returns true for valid cron with list values', () => {
    expect(validateCron('5,15,25 * * * *')).toBe(true)
  })

  it('returns false for invalid cron expression', () => {
    expect(validateCron('invalid-cron')).toBe(false)
  })

  it('returns false for random string', () => {
    expect(validateCron('abc def ghi')).toBe(false)
  })

  it('returns false for too few fields', () => {
    expect(validateCron('* * *')).toBe(false)
  })

  it('returns false for out of range values', () => {
    expect(validateCron('99 * * * *')).toBe(false)
  })
})
