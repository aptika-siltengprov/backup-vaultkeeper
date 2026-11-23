import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupDetailDialog } from './backup-detail-dialog'
import type { BackupJob } from '@/types'

// Mock the services that BackupDetailDialog imports
vi.mock('@/services/verify-backup-file', () => ({
  verifyBackupFile: vi.fn(),
}))
vi.mock('@/services/list-backup-verifications', () => ({
  listBackupVerifications: vi.fn().mockResolvedValue([]),
}))

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

describe('BackupDetailDialog', () => {
  const mockJob: BackupJob = {
    id: 'bk_456',
    appId: 1,
    storageTargetId: 10,
    storageTargetName: 'S3 Target',
    triggeredBy: 'manual',
    status: 'success',
    triggeredAt: '2026-06-26T12:00:00Z',
    startedAt: '2026-06-26T12:00:01Z',
    completedAt: '2026-06-26T12:00:10Z',
    bytesUploaded: 1048576, // 1MB
    durationSeconds: 9,
    errorMessage: null,
    failureReason: null,
    callbackUrl: null,
    createdAt: '2026-06-26T12:00:00Z',
    updatedAt: '2026-06-26T12:00:10Z',
    fileName: 'backup-456.tar.gz',
    filePath: '/var/backups/backup-456.tar.gz',
  }

  const openSpy = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()

    // Mock window.open
    Object.defineProperty(window, 'open', {
      value: openSpy,
      writable: true,
      configurable: true,
    })
  })

  it('triggers download using window.open', async () => {
    render(<BackupDetailDialog job={mockJob} open={true} onOpenChange={vi.fn()} />)

    const downloadButton = screen.getByRole('button', { name: /download/i })
    expect(downloadButton).toBeInTheDocument()

    // Trigger download click
    fireEvent.click(downloadButton)

    // In the new implementation, it should synchronously trigger window.open
    // and NOT invoke fetch.
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    expect(openSpy).toHaveBeenCalledWith('/api/backup-jobs/bk_456/download', '_blank')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('renders Failure Reason when failureReason is present and omits it when null', () => {
    const { rerender } = render(
      <BackupDetailDialog job={mockJob} open={true} onOpenChange={vi.fn()} />,
    )
    expect(screen.queryByText('Failure Reason')).not.toBeInTheDocument()

    rerender(
      <BackupDetailDialog
        job={{
          ...mockJob,
          status: 'failed',
          failureReason: 'verification_failed',
          errorMessage: 'Checksum mismatch',
        }}
        open={true}
        onOpenChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Failure Reason')).toBeInTheDocument()
    expect(screen.getByText('Verification failed')).toBeInTheDocument()
    expect(screen.getByText('(verification_failed)')).toBeInTheDocument()
  })
})
