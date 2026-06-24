import { describe, it, expect } from 'vitest'
import { cronMatches } from './scheduler-cron.js'

describe('cronMatches', () => {
  it('matches * * * * * for any minute', () => {
    const date = new Date(2026, 5, 24, 14, 30)
    expect(cronMatches('* * * * *', date)).toBe(true)
  })

  it('matches specific minute', () => {
    const date = new Date(2026, 5, 24, 14, 30)
    expect(cronMatches('30 * * * *', date)).toBe(true)
  })

  it('does not match non-matching minute', () => {
    const date = new Date(2026, 5, 24, 14, 31)
    expect(cronMatches('30 * * * *', date)).toBe(false)
  })

  it('matches specific hour and minute', () => {
    const date = new Date(2026, 5, 24, 2, 0)
    expect(cronMatches('0 2 * * *', date)).toBe(true)
  })

  it('does not match non-matching hour', () => {
    const date = new Date(2026, 5, 24, 3, 0)
    expect(cronMatches('0 2 * * *', date)).toBe(false)
  })

  it('matches day of week', () => {
    // 2026-06-24 is Wednesday (3)
    const date = new Date(2026, 5, 24, 2, 0)
    expect(cronMatches('0 2 * * 3', date)).toBe(true)
  })

  it('does not match non-matching day of week', () => {
    const date = new Date(2026, 5, 24, 2, 0)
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
    const date = new Date(2026, 5, 24, 2, 0)
    expect(cronMatches('0 2 24 * *', date)).toBe(true)
  })

  it('does not match non-matching day of month', () => {
    const date = new Date(2026, 5, 25, 2, 0)
    expect(cronMatches('0 2 24 * *', date)).toBe(false)
  })

  it('matches exact month', () => {
    const date = new Date(2026, 5, 24, 2, 0)
    expect(cronMatches('0 2 * 6 *', date)).toBe(true)
  })

  it('does not match non-matching month', () => {
    const date = new Date(2026, 6, 24, 2, 0)
    expect(cronMatches('0 2 * 6 *', date)).toBe(false)
  })
})
