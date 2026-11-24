import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { formatFailureReason, type BackupJob } from './backup-job'
import { BackupDetailDialog } from '../components/apps/backup-detail-dialog'

describe('BackupFailureReason concurrency_conflict', () => {
  it('formats concurrency_conflict as "Concurrency conflict"', () => {
    expect(formatFailureReason('concurrency_conflict')).toBe('Concurrency conflict')
  })

  it('renders "Concurrency conflict" in BackupDetailDialog for rejected job', () => {
    const job: BackupJob = {
      id: 'bk_rejected_1',
      appId: 1,
      storageTargetId: 1,
      storageTargetName: 'Local',
      triggeredBy: 'scheduled',
      status: 'rejected',
      triggeredAt: '2026-11-24T05:00:00.000Z',
      startedAt: null,
      completedAt: '2026-11-24T05:00:00.000Z',
      bytesUploaded: null,
      durationSeconds: null,
      errorMessage: 'Skipped scheduled backup: active job bk_active_1 is already in_progress',
      failureReason: 'concurrency_conflict',
      fileName: null,
      filePath: null,
      callbackUrl: null,
      createdAt: '2026-11-24T05:00:00.000Z',
      updatedAt: '2026-11-24T05:00:00.000Z',
    }

    render(<BackupDetailDialog job={job} open={true} onOpenChange={() => {}} />)
    expect(screen.getByText('Concurrency conflict')).toBeInTheDocument()
  })
})
