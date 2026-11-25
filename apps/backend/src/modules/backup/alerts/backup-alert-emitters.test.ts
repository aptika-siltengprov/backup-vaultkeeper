import { describe, it, expect, vi, beforeEach } from 'vitest'
import { db } from '../../../db.js'
import { initDatabase } from '../../../db-init-service.js'
import {
  emitBackupJobFailedAlert,
  emitScheduledTriggerRejectedAlert,
  emitVerificationFailedAlert,
} from './backup-alert-emitters.js'

const mockSendBackupAlert = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))

vi.mock('./backup-alert.service.js', () => ({
  sendBackupAlert: mockSendBackupAlert,
}))

describe('backup-alert-emitters', () => {
  let projectId: number

  beforeEach(() => {
    vi.clearAllMocks()
    initDatabase()
    const now = new Date().toISOString()
    const res = db
      .prepare(
        `INSERT INTO projects (name, key, created_at, updated_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(`alert-proj-${Date.now()}`, `alert-key-${Date.now()}`, now, now)
    projectId = Number(res.lastInsertRowid)
  })

  it('emitBackupJobFailedAlert sends backup_job_failed payload with project and job metadata', () => {
    emitBackupJobFailedAlert({
      id: 'job-123',
      app_id: projectId,
      status: 'failed',
      failure_reason: 'client_reported',
      triggered_by: 'manual',
      error_message: 'disk full',
    })

    expect(mockSendBackupAlert).toHaveBeenCalledTimes(1)
    const payload = mockSendBackupAlert.mock.calls[0][0]
    expect(payload.event).toBe('backup_job_failed')
    expect(payload.severity).toBe('error')
    expect(payload.message).toContain('job-123')
    expect(payload.project.id).toBe(projectId)
    expect(payload.job).toEqual({
      id: 'job-123',
      status: 'failed',
      failureReason: 'client_reported',
      triggerSource: 'manual',
      errorMessage: 'disk full',
    })
  })

  it('emitScheduledTriggerRejectedAlert sends scheduled_trigger_rejected payload', () => {
    emitScheduledTriggerRejectedAlert({
      id: 'job-456',
      app_id: projectId,
      status: 'rejected',
      failure_reason: 'trigger_rejected',
      triggered_by: 'scheduled',
      error_message: 'HTTP 503',
    })

    expect(mockSendBackupAlert).toHaveBeenCalledTimes(1)
    const payload = mockSendBackupAlert.mock.calls[0][0]
    expect(payload.event).toBe('scheduled_trigger_rejected')
    expect(payload.severity).toBe('error')
    expect(payload.message).toContain('HTTP 503')
    expect(payload.job?.failureReason).toBe('trigger_rejected')
  })

  it('emitVerificationFailedAlert sends verification_failed payload with verification metadata', () => {
    emitVerificationFailedAlert({
      project: { id: projectId, name: 'Alpha', key: 'alpha' },
      totalChecked: 2,
      failedCount: 2,
      passedCount: 0,
      triggerSource: 'scheduled',
      jobIds: [10, 11],
    })

    expect(mockSendBackupAlert).toHaveBeenCalledTimes(1)
    const payload = mockSendBackupAlert.mock.calls[0][0]
    expect(payload.event).toBe('verification_failed')
    expect(payload.severity).toBe('error')
    expect(payload.message).toContain('2/2')
    expect(payload.verification).toEqual({
      totalChecked: 2,
      failedCount: 2,
      passedCount: 0,
      triggerSource: 'scheduled',
      jobIds: [10, 11],
    })
  })
})
