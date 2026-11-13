import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  formatDuration,
  formatBytes,
  formatIncidentDuration,
  formatLatency,
  formatPercentage,
} from './formatters'
import { formatRelativeTime } from './date'

describe('formatters', () => {
  describe('formatDuration', () => {
    it('returns empty string for null or undefined', () => {
      expect(formatDuration(null)).toBe('')
      expect(formatDuration(undefined)).toBe('')
    })

    it('formats seconds less than 60', () => {
      expect(formatDuration(0)).toBe('0s')
      expect(formatDuration(45)).toBe('45s')
    })

    it('formats minutes and seconds', () => {
      expect(formatDuration(60)).toBe('1m 0s')
      expect(formatDuration(132)).toBe('2m 12s')
    })
  })

  describe('formatIncidentDuration', () => {
    it('returns fallback for null or undefined', () => {
      expect(formatIncidentDuration(null)).toBe('Ongoing')
      expect(formatIncidentDuration(undefined)).toBe('Ongoing')
      expect(formatIncidentDuration(null, '—')).toBe('—')
    })

    it('formats seconds under a minute', () => {
      expect(formatIncidentDuration(45)).toBe('45s')
    })

    it('formats minutes under an hour', () => {
      expect(formatIncidentDuration(120)).toBe('2m')
    })

    it('formats hours and remaining minutes', () => {
      expect(formatIncidentDuration(3600)).toBe('1h')
      expect(formatIncidentDuration(3720)).toBe('1h 2m')
    })
  })

  describe('formatLatency', () => {
    it('returns fallback for null or undefined', () => {
      expect(formatLatency(null)).toBe('—')
      expect(formatLatency(undefined)).toBe('—')
      expect(formatLatency(null, 'N/A')).toBe('N/A')
    })

    it('formats millisecond numbers to 1 decimal place', () => {
      expect(formatLatency(42.456)).toBe('42.5 ms')
      expect(formatLatency(100)).toBe('100 ms')
      expect(formatLatency(0)).toBe('0 ms')
    })
  })

  describe('formatPercentage', () => {
    it('returns fallback for null or undefined', () => {
      expect(formatPercentage(null)).toBe('—')
      expect(formatPercentage(undefined)).toBe('—')
      expect(formatPercentage(null, 'N/A')).toBe('N/A')
    })

    it('formats percentage numbers to 1 decimal place', () => {
      expect(formatPercentage(99.94)).toBe('99.9%')
      expect(formatPercentage(100)).toBe('100%')
      expect(formatPercentage(0)).toBe('0%')
    })
  })

  describe('formatBytes', () => {
    it('returns empty string for null or undefined', () => {
      expect(formatBytes(null)).toBe('')
      expect(formatBytes(undefined)).toBe('')
    })

    it('formats 0 bytes', () => {
      expect(formatBytes(0)).toBe('0 B')
    })

    it('formats bytes, KB, MB, GB correctly', () => {
      expect(formatBytes(512)).toBe('512 B')
      expect(formatBytes(1024)).toBe('1 KB')
      expect(formatBytes(1228.8)).toBe('1.2 KB')
      expect(formatBytes(47500544)).toBe('45.3 MB')
      expect(formatBytes(1288490188)).toBe('1.2 GB')
    })
  })

  describe('formatRelativeTime', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-06-21T12:00:00.000Z'))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('returns empty string for null, undefined, or invalid date', () => {
      expect(formatRelativeTime(null)).toBe('')
      expect(formatRelativeTime(undefined)).toBe('')
      expect(formatRelativeTime('invalid-date')).toBe('')
    })

    it('returns just now for very recent times', () => {
      const fiveSecondsAgo = new Date('2026-06-21T11:59:55.000Z').toISOString()
      expect(formatRelativeTime(fiveSecondsAgo)).toBe('just now')
    })

    it('returns seconds ago for times under a minute', () => {
      const thirtySecondsAgo = new Date('2026-06-21T11:59:30.000Z').toISOString()
      expect(formatRelativeTime(thirtySecondsAgo)).toBe('30s ago')
    })

    it('returns min ago for times under an hour', () => {
      const threeMinsAgo = new Date('2026-06-21T11:57:00.000Z').toISOString()
      expect(formatRelativeTime(threeMinsAgo)).toBe('3 min ago')
    })

    it('returns hours ago for times under a day', () => {
      const twoHoursAgo = new Date('2026-06-21T10:00:00.000Z').toISOString()
      expect(formatRelativeTime(twoHoursAgo)).toBe('2 hours ago')
    })

    it('returns yesterday for times around one day ago', () => {
      const yesterday = new Date('2026-06-20T12:00:00.000Z').toISOString()
      expect(formatRelativeTime(yesterday)).toBe('yesterday')
    })

    it('returns days ago for older times', () => {
      const threeDaysAgo = new Date('2026-06-18T12:00:00.000Z').toISOString()
      expect(formatRelativeTime(threeDaysAgo)).toBe('3 days ago')
    })
  })
})
