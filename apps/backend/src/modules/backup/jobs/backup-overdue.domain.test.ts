import { describe, expect, it } from 'vitest'
import { deriveBackupOverdue } from './backup-overdue.domain.js'

describe('deriveBackupOverdue', () => {
  const now = new Date('2026-11-19T12:00:00.000Z')

  it('returns not overdue when project is archived', () => {
    const result = deriveBackupOverdue({
      archived: true,
      backupSchedule: '0 * * * *',
      expectedBackupIntervalHours: 1,
      lastSuccessAt: '2026-11-18T00:00:00.000Z',
      projectCreatedAt: '2026-11-01T00:00:00.000Z',
      now,
    })
    expect(result).toEqual({ overdue: false, overdue_since: null })
  })

  it('returns not overdue when neither backupSchedule nor expectedBackupIntervalHours is set', () => {
    const result = deriveBackupOverdue({
      archived: false,
      backupSchedule: null,
      expectedBackupIntervalHours: null,
      lastSuccessAt: '2026-11-18T00:00:00.000Z',
      projectCreatedAt: '2026-11-01T00:00:00.000Z',
      now,
    })
    expect(result).toEqual({ overdue: false, overdue_since: null })
  })

  it('uses cron-derived interval (1h) + max(15m, 25% = 15m) = 75m grace boundary', () => {
    // 1h interval -> grace = 15m -> deadline = 75m after lastSuccessAt
    const atExactBoundary = deriveBackupOverdue({
      archived: false,
      backupSchedule: '0 * * * *',
      expectedBackupIntervalHours: 24, // ignored because backupSchedule is set
      lastSuccessAt: '2026-11-19T10:45:00.000Z', // 75m before 12:00:00Z
      projectCreatedAt: '2026-11-01T00:00:00.000Z',
      now,
    })
    expect(atExactBoundary).toEqual({ overdue: false, overdue_since: null })

    const pastBoundary = deriveBackupOverdue({
      archived: false,
      backupSchedule: '0 * * * *',
      expectedBackupIntervalHours: 24,
      lastSuccessAt: '2026-11-19T10:44:59.000Z', // 75m 1s before 12:00:00Z
      projectCreatedAt: '2026-11-01T00:00:00.000Z',
      now,
    })
    expect(pastBoundary).toEqual({
      overdue: true,
      overdue_since: '2026-11-19T11:59:59.000Z',
    })
  })

  it('falls back to expectedBackupIntervalHours when backupSchedule is null (24h + 6h = 30h)', () => {
    // 24h interval -> 25% = 6h (> 15m) -> deadline = 30h
    const withinGrace = deriveBackupOverdue({
      archived: false,
      backupSchedule: null,
      expectedBackupIntervalHours: 24,
      lastSuccessAt: '2026-11-18T06:00:00.000Z', // exactly 30h before 2026-11-19T12:00:00Z
      projectCreatedAt: '2026-11-01T00:00:00.000Z',
      now,
    })
    expect(withinGrace).toEqual({ overdue: false, overdue_since: null })

    const pastGrace = deriveBackupOverdue({
      archived: false,
      backupSchedule: null,
      expectedBackupIntervalHours: 24,
      lastSuccessAt: '2026-11-18T05:59:59.000Z',
      projectCreatedAt: '2026-11-01T00:00:00.000Z',
      now,
    })
    expect(pastGrace).toEqual({
      overdue: true,
      overdue_since: '2026-11-19T11:59:59.000Z',
    })
  })

  it('uses projectCreatedAt when lastSuccessAt is null', () => {
    const result = deriveBackupOverdue({
      archived: false,
      backupSchedule: null,
      expectedBackupIntervalHours: 1,
      lastSuccessAt: null,
      projectCreatedAt: '2026-11-19T10:00:00.000Z', // 2h ago, deadline was 11:15:00Z
      now,
    })
    expect(result).toEqual({
      overdue: true,
      overdue_since: '2026-11-19T11:15:00.000Z',
    })
  })
})
